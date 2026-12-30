import {
	CollectStrategy,
	DecryptionErrorCode,
	DecryptionSettings,
	DeviceId,
	DeviceLists,
	EncryptionAlgorithm,
	EncryptionSettings,
	HistoryVisibility,
	KeysClaimRequest,
	KeysQueryRequest,
	KeysUploadRequest,
	MegolmDecryptionError,
	OlmMachine,
	OtherUserIdentity,
	OwnUserIdentity,
	RoomId,
	ShieldColor,
	ShieldStateCode,
	SignatureUploadRequest,
	ToDeviceRequest,
	TrustRequirement,
	UserId,
	initAsync,
	type CrossSigningBootstrapRequests,
	type Device,
	type OutgoingRequest,
} from '@matrix-org/matrix-sdk-crypto-wasm';
import { MEGOLM_ALGORITHM } from '@rocket.chat/core-typings';

import { MatrixBackupQueue } from './MatrixBackupQueue.js';
import { initialMatrixDeviceName } from './MatrixDeviceName.js';
import { MatrixGossip } from './MatrixGossip.js';
import { prepareReset } from './MatrixIdentity.js';
import { alertMatrixIdentity } from './MatrixIdentityAlerts.js';
import { MatrixLocalKeysError, requireMatrixAccount } from './MatrixLocalKeys.js';
import { parseMatrixMedia, type MatrixMediaContent } from './MatrixMediaContent.js';
import { notifyPeerChange } from './MatrixPeerChanges.js';
import { MatrixRecovery, type MatrixRecoveryProof, MatrixRotationChangedError } from './MatrixRecovery.js';
import { observeMegolmEvent, type MegolmEvent } from './MatrixReplay.js';
import type { DeviceOperations, MatrixRequest } from './MatrixRequest.js';
import { interruptedRestores, restoreIntent } from './MatrixRestoreJournal.js';
import { matrixResetLock, resetJournal } from './MatrixStorage.js';
import {
	matrixReplyRelation,
	matrixReplyTarget,
	matrixThreadTarget,
	validMatrixEventId,
	type MatrixReplyDestination,
} from './MatrixThread.js';
import { hasMatrixUse, markMatrixUse } from './MatrixUse.js';
import { MatrixVerification, type VerificationAction, type VerificationState } from './MatrixVerification.js';
import { isVerification, type VerificationRoom } from './MatrixVerificationRoom.js';
import { wakeMatrix } from './MatrixWake.js';
import { MatrixWithheld, type MissingKeyReason } from './MatrixWithheld.js';

const ENCRYPTED = 'm.room.encrypted';

type Json = Record<string, unknown>;
type Encrypted = DeviceOperations['verificationEvent']['body'] & Json;
type Share = Pick<DeviceOperations['send']['body'], 'messages'>;
type Encryption = { algorithm: string; rotation_period_ms?: number; rotation_period_msgs?: number };
export type MatrixRoomDirectory = {
	userId: string;
	devices: { userId: string; deviceId: string; displayName?: string; verified: boolean; unsigned?: true }[];
	changed: string[];
};

export type MatrixDeviceList = {
	userId: string;
	currentDeviceId: string;
	primaryDeviceId?: string;
	verifiedSiblingId?: string;
	canSign?: boolean;
	signingTransferPending?: boolean;
	hasBackupKey?: boolean;
	backupStale?: boolean;
	backupVersion?: string;
	recoveryEnabled?: boolean;
	offlineDelivery?: 'ready' | 'unavailable';
	notificationPending?: boolean;
	backupState?: {
		rotation?: 'preparing' | 'ready' | 'committing';
		rotationVersion?: string;
		restorePending?: boolean;
		total: number;
		backedUp: number;
		retryAt?: number;
		pending: boolean;
	};
	identityChanges?: string[];
	devices: { deviceId: string; displayName?: string; fingerprint: string; status: 'active' | 'pending'; interruptedRecovery?: boolean }[];
};

type PublicKey = { keys: Record<string, string> };
type Directory = Omit<DeviceOperations['query']['result'], 'failures'>;
type Pins = { master?: string; devices: Record<string, string> };
type VerificationRecipient = { peer: string; master: string; signing: string };
type Replacement = { replacement: string; body: string };
type DecryptedMessage = string | MatrixMediaContent | Replacement | { verification: boolean };

const targetId = (user: string, device: string) => JSON.stringify([user, device]);
const signingKey = (key?: PublicKey) => key && Object.values(key.keys)[0];
const userIds = (users: string[]) => users.map((user) => new UserId(user));

function replacementTarget(outer: Json | undefined, eventId: string) {
	if (!outer) return;
	if (!validMatrixEventId(outer.event_id) || outer.event_id === eventId || Object.keys(outer).length !== 2) {
		throw new Error('Invalid Matrix replacement');
	}
	return outer.event_id;
}

function relationBinding(
	content: Json | undefined,
	eventId: string,
	roomMessage: boolean,
	target?: string,
	thread?: string,
	replyTo?: string,
) {
	const inner = content?.['m.relates_to'] as Json | undefined;
	if (inner && matrixReplyTarget(inner, eventId) !== replyTo) throw new Error('Invalid Matrix reply target');
	if (!thread && inner?.rel_type !== 'm.thread') return target;
	if (!thread || !roomMessage || (inner !== undefined && matrixThreadTarget(inner, eventId) !== thread)) {
		throw new Error('Invalid Matrix thread');
	}
	return `thread:${thread}`;
}

function textMessage(content: unknown): content is Json & { body: string } {
	if (!content || typeof content !== 'object') return false;
	const message = content as Json;
	return message.msgtype === 'm.text' && typeof message.body === 'string' && !('file' in message || 'url' in message);
}

function readReplacement(type: unknown, content: Json | undefined, target?: string): Replacement | undefined {
	const inner = content?.['m.relates_to'] as Json | undefined;
	const revised = content?.['m.new_content'];
	if (!target && inner?.rel_type !== 'm.replace' && revised === undefined) return;
	if (
		!target ||
		type !== 'm.room.message' ||
		!textMessage(content) ||
		!textMessage(revised) ||
		'm.new_content' in revised ||
		'm.relates_to' in revised ||
		(inner !== undefined && (inner?.rel_type !== 'm.replace' || inner.event_id !== target || Object.keys(inner).length !== 2))
	) {
		throw new Error('Invalid Matrix replacement');
	}
	return { replacement: target, body: revised.body };
}

function deviceFingerprint(device: Device, keys: Record<string, string> | undefined): string {
	const id = device.deviceId.toString();
	const curve = device.curve25519Key?.toBase64();
	const signing = device.ed25519Key?.toBase64();
	if (!curve || !signing || keys?.[`curve25519:${id}`] !== curve || keys?.[`ed25519:${id}`] !== signing || device.isBlacklisted()) {
		throw new Error('Unaccepted Matrix device keys');
	}
	return `${curve}:${signing}`;
}

export class MissingRoomKeyError extends Error {
	constructor(readonly reason: MissingKeyReason = 'delayed') {
		super('Waiting for Matrix room key');
	}
}

export class MatrixIdentityChangedError extends Error {
	constructor() {
		super('Matrix signing identity changed');
	}
}

function sessionExpired(started: number, lifetime: number, now: number): boolean {
	const age = now - started;
	return !Number.isSafeInteger(started) || started <= 0 || age < 0 || age >= lifetime;
}

function settings({ algorithm, rotation_period_ms, rotation_period_msgs }: Encryption): EncryptionSettings {
	if (algorithm !== MEGOLM_ALGORITHM) {
		throw new Error('Unsupported Matrix room encryption');
	}
	const result = new EncryptionSettings();
	result.algorithm = EncryptionAlgorithm.MegolmV1AesSha2;
	result.historyVisibility = HistoryVisibility.Joined;
	result.sharingStrategy = CollectStrategy.errorOnUnverifiedUserProblem();
	if (rotation_period_ms !== undefined) {
		result.rotationPeriod = BigInt(rotation_period_ms) * BigInt(1000);
	}
	if (rotation_period_msgs !== undefined) {
		result.rotationPeriodMessages = BigInt(rotation_period_msgs);
	}
	return result;
}

function roomKeyRequests(shares: ToDeviceRequest[], targets: Set<string>, rotate: boolean) {
	const requests = shares.map((share) => {
		if (share.event_type !== ENCRYPTED) throw new Error('Could not establish every Matrix Olm session');
		const body: Share = JSON.parse(share.body);
		for (const [user, devices] of Object.entries(body.messages)) {
			for (const id of Object.keys(devices)) {
				if (!targets.delete(targetId(user, id))) throw new Error('Unexpected Matrix room key recipient');
			}
		}
		return { share, body };
	});
	if (rotate && targets.size) throw new Error('Incomplete Matrix room key distribution');
	return requests;
}

export class MatrixDevice {
	private queue = Promise.resolve();

	private closed = false;

	private published = false;

	private signingKeysMissing = false;

	private checkRestore = true;

	private readonly recovery: MatrixRecovery;

	private exchange: MatrixGossip;

	private verifier: MatrixVerification;

	private selfVerificationComplete = false;

	private secretsReceived = false;

	private readonly missing = new Map<string, { until: number; absentFrom?: string }>();

	private readonly withheld: MatrixWithheld;

	private backupVersion?: string;

	private readonly backups: MatrixBackupQueue;

	private readonly nextAudit = new Map<string, number>();

	private readonly pendingQueries: Set<string>;

	private lastRoomDirectory?: { scope: string; directory: Directory };

	private constructor(
		private readonly machine: OlmMachine,
		private readonly userId: string,
		private readonly store: string,
		private readonly request: MatrixRequest,
	) {
		this.pendingQueries = new Set(JSON.parse(localStorage.getItem(`${store}:queries`) ?? '[]') as string[]);
		this.withheld = new MatrixWithheld(store);
		this.recovery = new MatrixRecovery(machine, request, (curve, ed) => this.pinnedSender(`${curve}:${ed}`));
		this.backups = new MatrixBackupQueue(store, () => this.run(() => this.reconcileHistory()));
		this.exchange = new MatrixGossip(machine, request, this.recovery);
		this.verifier = new MatrixVerification(machine, request);
		machine.registerRoomKeyUpdatedCallback(async () => {
			if (!this.closed) markMatrixUse(store);
		});
	}

	// Timeline hints must never prevent recovery or change which keys we accept.
	private rememberHistoryBoundary(scope: string, startedAt: number) {
		try {
			localStorage.setItem(`${this.store}:history:${scope}`, String(startedAt));
		} catch (error) {
			if (!(error instanceof DOMException && error.name === 'QuotaExceededError')) throw error;
		}
	}

	private async restoreHistory() {
		const startedAt = Date.now();
		const count = await this.recovery.restore();
		this.missing.clear();
		const version = await this.recovery.version();
		if (version) this.rememberHistoryBoundary(`backup:${version}`, startedAt);
		return count;
	}

	// An upload audit covers only the local keys. Finish interrupted downloads before declaring history safe.
	private async reconcileHistory(): Promise<void> {
		try {
			if (!this.checkRestore) return;
			const intent = await restoreIntent(this.store);
			if (
				intent &&
				intent.fingerprint === this.machine.identityKeys.ed25519.toBase64() &&
				intent.version === (await this.recovery.version())
			) {
				const list = await this.inventory();
				if (list.recoveryEnabled && list.backupVersion === intent.version && (await this.canSign(list))) {
					await this.restoreHistory();
				}
			}
			this.checkRestore = false;
		} finally {
			// A failed download must not prevent new messages from being backed up.
			await this.recovery.backup(async (version) => {
				const list = await this.inventory();
				return list.recoveryEnabled === true && list.backupVersion === version && this.canSign(list);
			});
		}
	}

	private recognizesSender(user: string, devices: Pins['devices'], fingerprint: string): boolean {
		return Object.values(devices).includes(fingerprint) || localStorage.getItem(`${this.store}:peer:${user}`) === fingerprint;
	}

	private pinnedSender(fingerprint: string): string | undefined {
		const prefix = `${this.store}:trust:`;
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i);
			if (!key?.startsWith(prefix)) continue;
			const user = key.slice(prefix.length);
			if (Object.values(this.pins(user).devices).includes(fingerprint)) return user;
		}
	}

	static async open(
		userId: string,
		deviceId: string,
		request: MatrixRequest,
		isRegistered?: () => Promise<boolean>,
	): Promise<MatrixDevice> {
		const store = `rc-matrix:${JSON.stringify([userId, deviceId])}`;
		const registered = await isRegistered?.();
		if (registered) await requireMatrixAccount(store);
		await initAsync();
		const machine = await OlmMachine.initialize(new UserId(userId), new DeviceId(deviceId), store);
		try {
			machine.roomKeyRequestsEnabled = false;
			machine.roomKeyForwardingEnabled = false;
			if (registered) {
				const list = await request('devices', {});
				const current = list.devices.find((device) => device.deviceId === deviceId);
				const device = list.keys.device_keys[userId]?.[deviceId];
				if (list.userId !== userId || list.currentDeviceId !== deviceId || !current || !device) {
					throw new Error('Missing current Matrix device');
				}
				const { ed25519, curve25519 } = machine.identityKeys;
				if (
					current.fingerprint !== ed25519.toBase64() ||
					device.keys[`ed25519:${deviceId}`] !== current.fingerprint ||
					device.keys[`curve25519:${deviceId}`] !== curve25519.toBase64()
				) {
					markMatrixUse(store);
					throw new MatrixLocalKeysError();
				}
			}
			if (!hasMatrixUse(store) && ((await machine.roomKeyCounts()).total || (await machine.getBackupKeys()).backupVersion)) {
				markMatrixUse(store);
			}
			return new MatrixDevice(machine, userId, store, request);
		} catch (error) {
			machine.close();
			throw error;
		}
	}

	// Key claims and room-key shares must not overlap, including during sync and shutdown.
	private run<T>(work: () => Promise<T>): Promise<T> {
		const result = this.queue.then(() => {
			if (this.closed) {
				throw new Error('Matrix device is closed');
			}
			return work();
		});
		this.queue = result.then(
			() => undefined,
			() => {
				this.lastRoomDirectory = undefined;
			},
		);
		return result;
	}

	close(revoked = false): Promise<void> {
		if (!this.closed) {
			this.closed = true;
			if (revoked) this.backups.clear();
			this.backups.close();
			this.queue = this.queue.then(() => {
				this.lastRoomDirectory = undefined;
				this.verifier.close();
				this.machine.close();
			});
		}
		return this.queue;
	}

	private async queryDevices(users: string[], scope?: string): Promise<Directory> {
		const previous = this.lastRoomDirectory;
		this.lastRoomDirectory = undefined;
		await this.machine.updateTrackedUsers(userIds(users));
		const outgoing = await this.machine.outgoingRequests();
		// A live audience can replace a forced query, never a refresh requested by sync or Rust.
		if (
			scope &&
			previous?.scope === scope &&
			!users.some((user) => this.pendingQueries.has(user)) &&
			!outgoing.some((item) => item instanceof KeysQueryRequest)
		) {
			return previous.directory;
		}
		const pending = new Set(users);
		const directory = { device_keys: {}, master_keys: {}, self_signing_keys: {}, user_signing_keys: {} };
		const merge = async (item: KeysQueryRequest, body: DeviceOperations['query']['body']) => {
			const result = await this.request('query', body);
			if (this.closed) throw new Error('Matrix device is closed');
			if (Object.keys(body.device_keys).some((user) => !result.device_keys?.[user])) {
				throw new Error('Missing advertised Matrix peer device: incomplete directory');
			}
			await this.mark(item, result);
			Object.assign(directory.device_keys, result.device_keys);
			Object.assign(directory.master_keys, result.master_keys);
			Object.assign(directory.self_signing_keys, result.self_signing_keys);
			Object.assign(directory.user_signing_keys, result.user_signing_keys);
		};
		// Resolve queued queries before asking Rust for sessions, without disclosing unrelated room participants.
		for (const item of outgoing) {
			if (!(item instanceof KeysQueryRequest)) continue;
			const body: DeviceOperations['query']['body'] = JSON.parse(item.body);
			for (const user of Object.keys(body.device_keys)) {
				if (!pending.delete(user) && user !== this.userId) delete body.device_keys[user];
			}
			if (Object.keys(body.device_keys).length) await merge(item, body);
		}
		// Always refresh the other recipients, even if a device-list notification was missed.
		if (pending.size) {
			const item = this.machine.queryKeysForUsers(userIds([...pending]));
			await merge(item, JSON.parse(item.body));
		}
		return directory;
	}

	private pins(user: string): Pins {
		const value = localStorage.getItem(`${this.store}:trust:${user}`);
		return value ? (JSON.parse(value) as Pins) : { devices: {} };
	}

	private identityChanges(): string[] {
		const prefix = `${this.store}:changed:`;
		return Object.keys(localStorage)
			.filter((key) => key.startsWith(prefix))
			.map((key) => key.slice(prefix.length));
	}

	private recordChange(user: string): void {
		const key = `${this.store}:changed:${user}`;
		if (localStorage.getItem(key)) return;
		localStorage.setItem(key, '1');
		notifyPeerChange(key);
		if (user === this.userId) {
			// A completed comparison from before this change cannot confirm the new signing chain.
			this.verifier.close();
			this.verifier = new MatrixVerification(this.machine, this.request);
			alertMatrixIdentity('changed');
		}
	}

	private identityChanged(user: string): never {
		this.recordChange(user);
		throw new MatrixIdentityChangedError();
	}

	private ownChanged(): boolean {
		return Boolean(localStorage.getItem(`${this.store}:changed:${this.userId}`));
	}

	// Inventory may include pending devices. Validate the first user-signing key without changing the live recipient set.
	private async validUserSigningKey({ master_keys, self_signing_keys, user_signing_keys }: Directory, expected: string): Promise<boolean> {
		const verifier = await OlmMachine.initialize(this.machine.userId, this.machine.deviceId);
		try {
			const query = verifier.queryKeysForUsers([verifier.userId]);
			await verifier.markRequestAsSent(
				query.id,
				query.type,
				JSON.stringify({
					device_keys: {},
					master_keys,
					self_signing_keys,
					user_signing_keys,
				}),
			);
			const identity = await verifier.getIdentity(verifier.userId);
			try {
				return identity instanceof OwnUserIdentity && signingKey(JSON.parse(identity.userSigningKey)) === expected;
			} finally {
				identity?.free();
			}
		} finally {
			verifier.close();
		}
	}

	// Keep the first observed signing chain even before this login has sent a message.
	private async observeOwnIdentity(keys: Directory): Promise<void> {
		const master = signingKey(keys.master_keys?.[this.userId]);
		const self = signingKey(keys.self_signing_keys?.[this.userId]);
		const user = signingKey(keys.user_signing_keys?.[this.userId]);
		const key = `${this.store}:own-signing`;
		const previous = localStorage.getItem(key);
		const chain = JSON.stringify([master, self, user]);
		if (previous) {
			if (previous === chain || this.ownChanged()) return;
			if (user && previous === JSON.stringify([master, self, null]) && (await this.validUserSigningKey(keys, user))) {
				localStorage.setItem(key, chain);
			} else {
				this.recordChange(this.userId);
			}
			return;
		}
		const pinned = this.pins(this.userId).master;
		if (pinned && pinned !== master) this.recordChange(this.userId);
		else if (master && self) localStorage.setItem(key, chain);
	}

	private async acceptOwnIdentity(keys: Directory): Promise<void> {
		const master = await this.checkIdentity(this.userId, keys, undefined, true);
		if (!master) throw new Error('Missing verified Matrix identity');
		const self = signingKey(keys.self_signing_keys?.[this.userId]);
		const user = signingKey(keys.user_signing_keys?.[this.userId]);
		localStorage.setItem(`${this.store}:own-signing`, JSON.stringify([master, self, user]));
		localStorage.setItem(`${this.store}:trust:${this.userId}`, JSON.stringify({ ...this.pins(this.userId), master }));
		if (this.ownChanged()) {
			localStorage.removeItem(`${this.store}:changed:${this.userId}`);
			notifyPeerChange(`${this.store}:changed:${this.userId}`);
		}
	}

	private async checkIdentity(user: string, directory: Directory, pinned?: string, confirmed = false): Promise<string | undefined> {
		const master = signingKey(directory.master_keys?.[user]);
		if (user === this.userId && !confirmed) {
			await this.observeOwnIdentity(directory);
			if (this.ownChanged()) throw new MatrixIdentityChangedError();
		}
		if (pinned && master !== pinned) this.identityChanged(user);
		const identity: OwnUserIdentity | OtherUserIdentity | undefined = await this.machine.getIdentity(new UserId(user));
		if (!identity) {
			if (pinned) this.identityChanged(user);
			if (directory.master_keys?.[user] || directory.self_signing_keys?.[user] || user === this.userId) {
				throw new Error('Unaccepted Matrix signing identity');
			}
			return;
		}
		try {
			if (
				(identity instanceof OtherUserIdentity && identity.identityNeedsUserApproval()) ||
				(!(identity instanceof OtherUserIdentity) &&
					signingKey(JSON.parse(identity.userSigningKey)) !== signingKey(directory.user_signing_keys?.[user])) ||
				(confirmed && !identity.isVerified()) ||
				identity.hasVerificationViolation() ||
				signingKey(JSON.parse(identity.masterKey)) !== master ||
				signingKey(JSON.parse(identity.selfSigningKey)) !== signingKey(directory.self_signing_keys?.[user])
			) {
				this.identityChanged(user);
			}
			return master;
		} finally {
			identity.free();
		}
	}

	// Rust device handles can keep a retired login's IndexedDB connection open beyond machine.close().
	private async advertisedDevices(user: string, directory: Directory, allowEmpty = false, includeLabels = false) {
		const advertised = directory.device_keys[user];
		const count = advertised && Object.keys(advertised).length;
		if (!advertised || (!count && !allowEmpty)) throw new Error('Missing advertised Matrix peer device');
		const known = await this.machine.getUserDevices(new UserId(user));
		const devices: Device[] = known.devices();
		try {
			if (devices.length !== count) throw new Error('Unaccepted Matrix device keys');
			return devices.map((device) => {
				const id = device.deviceId.toString();
				const fingerprint = deviceFingerprint(device, advertised[id]?.keys);
				return {
					id,
					fingerprint,
					signed: device.isCrossSignedByOwner(),
					verified: device.isVerified(),
					offline: device.isDehydrated,
					displayName: includeLabels ? device.displayName?.trim() : undefined,
				};
			});
		} finally {
			for (const device of devices) device.free();
			known.free();
		}
	}

	private checkFingerprints(user: string, devices: { id: string; fingerprint: string }[], pins: Pins, addNew: boolean) {
		const first = localStorage.getItem(`${this.store}:peer:${user}`);
		const previous = pins.master ? undefined : Object.values(pins.devices);
		const accepted = first || previous?.length ? new Set<string>() : undefined;
		let added = false;
		for (const { id, fingerprint } of devices) {
			if (Object.hasOwn(pins.devices, id)) {
				if (pins.devices[id] !== fingerprint) throw new Error('Matrix device identity changed');
			} else if (addNew) {
				pins.devices[id] = fingerprint;
				added = true;
			}
			accepted?.add(fingerprint);
		}
		if ((first && !accepted?.has(first)) || (previous?.length && !previous.some((value) => accepted?.has(value)))) {
			throw new Error('Matrix device identity changed');
		}
		return { first, added };
	}

	// Pin accepted keys separately from the live recipient set, so removing a device cannot erase verified history.
	private async checkDevices(user: string, directory: Directory, targets?: Set<string>, allowEnrolling = false): Promise<Pins> {
		if (localStorage.getItem(`${this.store}:changed:${user}`)) throw new MatrixIdentityChangedError();
		const pins = this.pins(user);
		const master = await this.checkIdentity(user, directory, pins.master);
		const enrolling = allowEnrolling && !master && !Object.keys(pins.devices).length;
		const devices = await this.advertisedDevices(user, directory, enrolling);
		const { first, added } = this.checkFingerprints(user, devices, pins, !enrolling);
		if (enrolling && !first) return pins;
		// A pre-upgrade fingerprint preserves history but never authorizes new key sharing.
		for (const { signed, id } of devices) {
			if (!master || !signed) throw new Error('Matrix device is not signed by its owner');
			if (user !== this.userId || id !== this.machine.deviceId.toString()) targets?.add(targetId(user, id));
		}
		if (added || master !== pins.master) {
			pins.master = master;
			localStorage.setItem(`${this.store}:trust:${user}`, JSON.stringify(pins));
		}
		if (first) localStorage.removeItem(`${this.store}:peer:${user}`);
		return pins;
	}

	inspectRoom(peers: string[]): Promise<MatrixRoomDirectory> {
		return this.run(async () => {
			if (!peers.includes(this.userId) || new Set(peers).size !== peers.length) throw new Error('Invalid Matrix joined users');
			const directory = await this.queryDevices(peers);
			const devices: MatrixRoomDirectory['devices'] = [];
			const changed: string[] = [];
			for (const userId of peers) {
				const known = await this.advertisedDevices(userId, directory, false, true);
				const pins = this.pins(userId);
				this.checkFingerprints(userId, known, pins, false);
				let changedIdentity = Boolean(localStorage.getItem(`${this.store}:changed:${userId}`));
				if (!changedIdentity) {
					try {
						await this.checkIdentity(userId, directory, pins.master);
					} catch (error) {
						if (!(error instanceof MatrixIdentityChangedError)) throw error;
						changedIdentity = true;
					}
				}
				if (changedIdentity) changed.push(userId);
				for (const device of known) {
					if (device.offline) continue;
					const unsigned = !directory.master_keys?.[userId] || !device.signed;
					devices.push({
						userId,
						deviceId: device.id,
						verified: !unsigned && !changedIdentity && device.verified,
						...(device.displayName && { displayName: device.displayName }),
						...(unsigned && !changedIdentity && { unsigned: true }),
					});
				}
			}
			if (!Object.hasOwn(directory.device_keys[this.userId], this.machine.deviceId.toString()))
				throw new Error('Missing current Matrix device');
			return { userId: this.userId, devices, changed };
		});
	}

	private async submit(item: OutgoingRequest, share?: Share): Promise<void> {
		if (item instanceof KeysUploadRequest) {
			const body: DeviceOperations['upload']['body'] = JSON.parse(item.body);
			if (body.device_keys) body.initial_device_display_name = initialMatrixDeviceName(navigator.userAgent);
			return this.mark(item, await this.request('upload', body));
		}
		if (item instanceof KeysClaimRequest) {
			const body: DeviceOperations['claim']['body'] = JSON.parse(item.body);
			const result = await this.request('claim', body);
			const claimed = result.one_time_keys;
			for (const user of Object.keys(body.one_time_keys)) {
				for (const id of Object.keys(body.one_time_keys[user])) {
					if (!Object.keys(claimed?.[user]?.[id] ?? {}).some((name) => name.startsWith('signed_curve25519:'))) {
						throw new Error('No signed one-time key for Matrix device');
					}
				}
			}
			return this.mark(item, result);
		}
		if (item instanceof SignatureUploadRequest) {
			const body: DeviceOperations['signatures']['body'] = JSON.parse(item.body);
			return this.mark(item, await this.request('signatures', body));
		}
		if (item instanceof ToDeviceRequest && item.event_type === ENCRYPTED && share) {
			return this.mark(item, await this.request('send', { type: item.event_type, txnId: item.txn_id, messages: share.messages }));
		}
		throw new Error('Unsupported Matrix crypto request');
	}

	private async mark(item: OutgoingRequest, result: Json): Promise<void> {
		if (result.failures && Object.keys(result.failures).length) {
			throw new Error('Matrix key exchange failed');
		}
		if (item.id) {
			await this.machine.markRequestAsSent(item.id, item.type, JSON.stringify(result));
		}
	}

	private async hasSigningKeys(): Promise<boolean> {
		const status = await this.machine.crossSigningStatus();
		return status.hasMaster && status.hasSelfSigning && status.hasUserSigning;
	}

	private async signDevice(keys?: Directory): Promise<void> {
		const key = `${this.store}:signed`;
		const id = this.machine.deviceId.toString();
		const master = signingKey(keys?.master_keys?.[this.userId]);
		const signer = signingKey(keys?.self_signing_keys?.[this.userId]);
		const signed = signer && keys?.device_keys[this.userId]?.[id]?.signatures?.[this.userId]?.[`ed25519:${signer}`];
		const complete = localStorage.getItem(key) !== null || Boolean(signed);
		if (!(await this.hasSigningKeys())) {
			const existing = await this.machine.getIdentity(this.machine.userId);
			existing?.free();
			if (complete || master || existing) {
				// Keep the device available for key recovery, not for fresh shares or a new identity.
				this.signingKeysMissing = true;
				markMatrixUse(this.store);
				return;
			}
		}
		if (!complete) {
			// A partial publication must resume with the original identity, never reset it.
			const bootstrap: CrossSigningBootstrapRequests = await this.machine.bootstrapCrossSigning(false);
			const upload = bootstrap.uploadKeysRequest;
			if (upload) {
				await this.submit(upload);
			}
			const signing: Required<DeviceOperations['signing']['body']> = JSON.parse(bootstrap.uploadSigningKeysRequest.body);
			const proof = bootstrap.uploadSignaturesRequest;
			const signatures: DeviceOperations['recover']['body'] = JSON.parse(proof.body);
			await this.mark(proof, await this.request('signatures', { signing, signatures }));
			localStorage.setItem(
				`${this.store}:own-signing`,
				JSON.stringify([signingKey(signing.master_key), signingKey(signing.self_signing_key), signingKey(signing.user_signing_key)]),
			);
			localStorage.setItem(key, '1');
		}
	}

	private async inventory(): Promise<MatrixDeviceList & { keys?: Directory }> {
		this.lastRoomDirectory = undefined;
		const list = await this.request('devices', {});
		const current = list.devices.find(({ deviceId }) => deviceId === list.currentDeviceId);
		if (
			list.userId !== this.userId ||
			list.currentDeviceId !== this.machine.deviceId.toString() ||
			current?.fingerprint !== this.machine.identityKeys.ed25519.toBase64()
		) {
			throw new Error('Matrix device fingerprint mismatch');
		}
		this.backupVersion = list.backupVersion;
		if (list.keys) {
			const target = localStorage.getItem(`${this.store}:reset`);
			if (target && (target === '1' || target === signingKey(list.keys.master_keys?.[this.userId]))) {
				await this.resumeReset(list.keys);
			}
			await this.observeOwnIdentity(list.keys);
		}
		return list;
	}

	private async upload(): Promise<void> {
		for (const item of await this.machine.outgoingRequests()) {
			if (item instanceof KeysUploadRequest) await this.submit(item);
		}
	}

	private async enroll(): Promise<void> {
		const target = localStorage.getItem(`${this.store}:reset`);
		// A closed requester cannot finish its reset. Only reconcile abandoned work, never wait on a dialog.
		const abandoned =
			target &&
			(await navigator.locks.request(matrixResetLock(this.machine.deviceId.toString()), { ifAvailable: true }, (lock) => Boolean(lock)));
		if (this.published && !abandoned) return;
		await this.upload();
		const list = await this.inventory();
		if (abandoned && localStorage.getItem(`${this.store}:reset`) === target) await this.discardReset();
		const { primaryDeviceId, currentDeviceId, devices } = list;
		if (!this.ownChanged()) {
			if (currentDeviceId === primaryDeviceId) {
				await this.signDevice(list.keys);
			} else if (localStorage.getItem(`${this.store}:signed`) || (list.recoveryEnabled && (await this.recovery.hasBackup()))) {
				// Approval alone does not imply this browser ever held private signing keys.
				this.signingKeysMissing = !(await this.hasSigningKeys());
				if (this.signingKeysMissing) markMatrixUse(this.store);
			}
			if (devices.some((d) => d.deviceId === currentDeviceId && d.status === 'active')) this.backups.start();
		}
		this.published = true;
	}

	publish(): Promise<void> {
		return this.run(() => this.enroll());
	}

	private async canSign({ devices, currentDeviceId }: MatrixDeviceList): Promise<boolean> {
		if (this.ownChanged() || !devices.some((d) => d.deviceId === currentDeviceId && d.status === 'active')) return false;
		return this.hasSigningKeys();
	}

	// An approved device alone cannot be relied on for interactive key sharing after logout.
	private async verifiedSibling({ devices, keys, currentDeviceId }: MatrixDeviceList & { keys?: Directory }): Promise<string | undefined> {
		if (!keys || this.ownChanged()) return;
		for (const { deviceId, fingerprint, status } of devices) {
			if (deviceId === currentDeviceId || status !== 'active') continue;
			const advertised = keys.device_keys[this.userId]?.[deviceId]?.keys;
			if (!advertised || advertised[`ed25519:${deviceId}`] !== fingerprint) continue;
			const device: Device | undefined = await this.machine.getDevice(this.machine.userId, new DeviceId(deviceId));
			try {
				if (
					device &&
					!device.isDeleted() &&
					!device.isBlacklisted() &&
					device.isLocallyTrusted() &&
					device.isCrossSigningTrusted() &&
					device.ed25519Key?.toBase64() === fingerprint &&
					device.curve25519Key?.toBase64() === advertised[`curve25519:${deviceId}`]
				)
					return deviceId;
			} finally {
				device?.free();
			}
		}
	}

	private async restoreStatus({ devices, currentDeviceId, userId }: MatrixDeviceList, version?: string) {
		const intents = await interruptedRestores(userId);
		if (!intents.size) return;
		for (const device of devices) {
			if (device.deviceId === currentDeviceId || device.status !== 'active') continue;
			const interrupted = intents.get(`rc-matrix:${JSON.stringify([userId, device.deviceId])}`);
			if (interrupted?.approval && interrupted.fingerprint === device.fingerprint) device.interruptedRecovery = true;
		}
		const current = intents.get(this.store);
		return current && current.version === version && current.fingerprint === this.machine.identityKeys.ed25519.toBase64();
	}

	async devices(purpose?: 'logout'): Promise<MatrixDeviceList> {
		// A logout refresh must complete the original job, not just publish a device while a history upload is still pending.
		if (purpose === 'logout' && this.backups.status().pending) {
			try {
				await this.backups.runNow();
			} catch (error) {
				if (!this.backups.status().pending) throw error;
			}
		}
		return this.run(async () => {
			const inventory = await this.inventory();
			const { userId, currentDeviceId, primaryDeviceId, devices, recoveryEnabled, notificationPending } = inventory;
			const canSign = await this.canSign(inventory);
			const previous = await this.recovery.version();
			const lifecycle =
				recoveryEnabled && (previous || canSign) ? await this.recovery.lifecycle(canSign ? inventory.backupVersion : undefined) : undefined;
			const version = previous ?? (await this.recovery.version());
			if (!previous && version) this.backups.schedule();
			const backupStale = Boolean(version && inventory.backupVersion && inventory.backupVersion !== version);
			const hasBackupKey = Boolean(version && !backupStale && recoveryEnabled);
			const verifiedSiblingId = purpose === 'logout' && hasBackupKey ? await this.verifiedSibling(inventory) : undefined;
			const queue = this.backups.status();
			const refresh = purpose === 'logout' && canSign && !lifecycle?.rotation && !queue.pending;
			const offlineDelivery = hasBackupKey ? await this.recovery.offlineDelivery(refresh) : undefined;
			const restorePending = recoveryEnabled && canSign && (await this.restoreStatus(inventory, version));
			const backupState = lifecycle && version ? { ...lifecycle, ...queue, ...(restorePending && { restorePending }) } : undefined;
			return {
				userId,
				currentDeviceId,
				primaryDeviceId,
				devices,
				recoveryEnabled,
				notificationPending,
				backupVersion: inventory.backupVersion,
				canSign,
				hasBackupKey,
				backupStale,
				backupState,
				offlineDelivery,
				identityChanges: this.identityChanges(),
				...(!canSign && this.exchange.signingTransferPending && { signingTransferPending: true }),
				...(verifiedSiblingId && { verifiedSiblingId }),
			};
		});
	}

	setupRecovery(): Promise<string> {
		return this.run(async () => {
			const list = await this.inventory();
			if (list.recoveryEnabled || !(await this.canSign(list))) throw new Error('Matrix recovery setup unavailable');
			markMatrixUse(this.store);
			try {
				return await this.recovery.setup();
			} finally {
				this.backups.schedule();
			}
		});
	}

	private async accountKeys(recovering = false) {
		const { keys, devices, currentDeviceId } = await this.inventory();
		if (!keys) throw new Error('Missing Matrix account identity');
		for (const { deviceId, status } of devices) {
			if (status === 'pending' && deviceId !== currentDeviceId) delete keys.device_keys[this.userId][deviceId];
		}
		if (!recovering && this.ownChanged()) throw new MatrixIdentityChangedError();
		return { keys, pending: devices.some((d) => d.deviceId === currentDeviceId && d.status === 'pending') };
	}

	checkRecovery(key: string): Promise<MatrixRecoveryProof | undefined> {
		return this.run(async () => {
			const { keys, pending } = await this.accountKeys();
			const proof = await this.recovery.check(key, keys);
			return pending || this.backups.status().pending ? undefined : proof;
		});
	}

	confirmRecovery(proof: MatrixRecoveryProof): Promise<void> {
		return this.run(async () => {
			const { pending } = await this.accountKeys();
			if (pending || this.backups.status().pending) throw new Error('Matrix backup pending');
			await this.recovery.confirm(proof);
		});
	}

	recover(key: string): Promise<number> {
		return this.run(async () => {
			const { keys, pending } = await this.accountKeys(true);
			await this.recovery.recover(key, keys, this.ownChanged(), pending);
			markMatrixUse(this.store);
			if (pending) {
				const self: Device | undefined = await this.machine.getDevice(new UserId(this.userId), this.machine.deviceId);
				if (!self) throw new Error('Missing Matrix recovery device');
				try {
					deviceFingerprint(self, keys.device_keys[this.userId][self.deviceId.toString()].keys);
					const signature: SignatureUploadRequest = await self.verify();
					const body: DeviceOperations['recover']['body'] = JSON.parse(signature.body);
					await this.request('recover', body);
				} finally {
					self.free();
				}
			}
			await this.acceptOwnIdentity(keys);
			localStorage.setItem(`${this.store}:signed`, '1');
			this.checkRestore = true;
			this.backups.start();
			return this.restoreHistory();
		});
	}

	private rotationFailed(error: unknown): never {
		if (!(error instanceof MatrixRotationChangedError)) this.backups.schedule();
		throw error;
	}

	rotateRecovery(expectedVersion?: string): Promise<{ recoveryKey: string; version: string }> {
		return this.run(async () => {
			const list = await this.inventory();
			if (!list.recoveryEnabled || !(await this.canSign(list))) throw new Error('Matrix rotation requires a signing device');
			try {
				return await this.recovery.rotate(expectedVersion);
			} catch (error) {
				return this.rotationFailed(error);
			}
		});
	}

	commitRotation(version: string): Promise<void> {
		return this.run(async () => {
			try {
				await this.recovery.commitRotation(version);
			} catch (error) {
				this.rotationFailed(error);
			}
			this.backups.schedule();
		});
	}

	cancelRotation(version: string): Promise<void> {
		return this.run(async () => {
			await this.recovery.cancelRotation(version);
			this.backups.schedule();
		});
	}

	private async loadDirectory(userId: string, keys: Directory) {
		const query = this.machine.queryKeysForUsers([new UserId(userId)]);
		await this.machine.markRequestAsSent(query.id, query.type, JSON.stringify(keys));
	}

	private async resumeReset(keys: Directory): Promise<void> {
		const pending = await resetJournal(this.store);
		if (pending && signingKey(keys.master_keys?.[this.userId]) === pending.master) {
			this.backups.clear();
			await this.recovery.invalidate();
			await this.loadDirectory(this.userId, keys);
			const { seeds } = pending;
			const status = await this.machine.importCrossSigningKeys(seeds.master, seeds.selfSigning, seeds.userSigning);
			if (!status.hasMaster || !status.hasSelfSigning || !status.hasUserSigning) throw new Error('Incomplete Matrix reset');
			await this.acceptOwnIdentity(keys);
			localStorage.setItem(`${this.store}:signed`, '1');
			localStorage.removeItem(`${this.store}:sync`);
			this.exchange = new MatrixGossip(this.machine, this.request, this.recovery);
			this.verifier.close();
			this.verifier = new MatrixVerification(this.machine, this.request);
			this.secretsReceived = false;
			this.missing.clear();
			this.withheld.clear();
			if (pending.startedAt) this.rememberHistoryBoundary('reset', pending.startedAt);
		}
		await this.discardReset();
	}

	private async discardReset() {
		await resetJournal(this.store, null);
		localStorage.removeItem(`${this.store}:reset`);
	}

	stageIdentityReset() {
		return this.run(async () => {
			const { keys } = await this.accountKeys();
			const previous = signingKey(keys.master_keys?.[this.userId]);
			if (!previous) throw new Error('Missing Matrix master key');
			const { body, pending } = await prepareReset(this.machine, previous, keys.device_keys[this.userId][this.machine.deviceId.toString()]);
			await resetJournal(this.store, { ...pending, startedAt: Date.now() });
			localStorage.setItem(`${this.store}:reset`, pending.master);
			return { body, master: pending.master };
		});
	}

	finishIdentityReset(master: string): Promise<boolean> {
		return this.run(async () => {
			const target = localStorage.getItem(`${this.store}:reset`);
			if (target && target !== master) throw new Error('Matrix identity reset changed');
			this.published = false;
			await this.enroll();
			if (localStorage.getItem(`${this.store}:reset`) === master) await this.discardReset();
			return this.pins(this.userId).master === master && !this.ownChanged();
		});
	}

	private async controls(peer: string, verification: boolean) {
		const { ids, events } = await this.request('controlSync', { peer });
		const consumed: string[] = [];
		const batch = events.filter(({ type }, index) => {
			if (typeof type !== 'string' || type.startsWith('m.key.verification.') !== verification) return false;
			consumed.push(ids[index]);
			return true;
		});
		return { batch, ack: () => (consumed.length ? this.request('controlAck', { ids: consumed }) : undefined) };
	}

	verification(peer: string, action: VerificationAction, room?: VerificationRoom): Promise<VerificationState> {
		return this.run(async () => {
			const self = peer === this.userId;
			if (room && (self || room.peers.length !== 2 || !room.peers.includes(peer) || !room.peers.includes(this.userId))) {
				throw new Error('Expected Matrix direct room');
			}
			if (!self) await this.queryDevices([this.userId]);
			const directory = self ? (await this.inventory()).keys : await this.request('trustQuery', { peer });
			if (!directory) throw new Error('Missing Matrix account identity');
			let state: VerificationState;
			if (room) {
				if (this.ownChanged()) throw new MatrixIdentityChangedError();
				const { roomId, peers, encryption, audience } = room;
				const { events } = await this.request('verificationEvents', {});
				state = await this.verifier.roomStep(peer, action, directory, {
					roomId,
					events,
					changeKey: `${this.store}:changed:${peer}`,
					send: async (type, content, master, signing, timeline) => {
						const { event_id } = timeline
							? await this.request('verificationSend', { type, content })
							: await this.request(
									'verificationEvent',
									await this.encryptEvent(roomId, peers, encryption, undefined, audience, type, content, { peer, master, signing }),
								);
						if (typeof event_id !== 'string' || !event_id.startsWith('$')) throw new Error('Missing Matrix verification event ID');
						return event_id;
					},
				});
			} else {
				if (action.type === 'requestRoom') throw new Error('Expected Matrix direct room');
				const { batch, ack } = await this.controls(peer, true);
				state = await this.verifier.step(peer, action, directory, batch);
				await ack();
			}
			const verified = state.phase === 'done' && state.verified;
			if (self) {
				if (verified && this.ownChanged()) {
					await this.acceptOwnIdentity(directory);
					this.backups.start();
				}
				if (verified && !this.selfVerificationComplete && state.deviceId) {
					const master = signingKey(directory.master_keys?.[peer]);
					const target = state.devices.find(({ deviceId }) => deviceId === state.deviceId);
					if (master && target) {
						this.exchange.verified(target.deviceId, target.fingerprint, master, await this.hasSigningKeys());
					}
					this.missing.clear();
					wakeMatrix();
				}
				this.selfVerificationComplete = verified;
			} else if (verified) {
				const master = await this.checkIdentity(peer, directory);
				if (!master) throw new Error('Missing verified Matrix identity');
				localStorage.setItem(`${this.store}:trust:${peer}`, JSON.stringify({ ...this.pins(peer), master }));
				localStorage.removeItem(`${this.store}:changed:${peer}`);
				notifyPeerChange(`${this.store}:changed:${peer}`);
			}
			return state;
		});
	}

	private async exchangeKeys(action?: Parameters<MatrixGossip['step']>[2], background = false) {
		const { batch, ack } = await this.controls(this.userId, false);
		if (background && !action && !batch.length && !this.exchange.startingHandoff) return;
		const { keys, pending } = await this.accountKeys();
		if (pending) throw new Error('Matrix device pending');
		const result = await this.exchange.step(keys, batch, action);
		await ack();
		this.secretsReceived ||= result.received;
		if (result.received) {
			localStorage.setItem(`${this.store}:signed`, '1');
			markMatrixUse(this.store);
			this.backups.start();
		}
		return result;
	}

	gossip(action?: { type: 'request' } | { type: 'provide'; deviceId: string }) {
		return this.run(async () => {
			const result = await this.exchangeKeys(action);
			if (!result) throw new Error('Missing Matrix exchange result');
			const received = this.secretsReceived;
			this.secretsReceived = false;
			return { ...result, received };
		});
	}

	backup(): Promise<void> {
		return this.backups.runNow();
	}

	restore(): Promise<number> {
		return this.run(async () => {
			try {
				return await this.restoreHistory();
			} catch (error) {
				this.checkRestore = true;
				this.backups.start();
				throw error;
			}
		});
	}

	approve(deviceId: string, fingerprint: string): Promise<void> {
		return this.run(async () => {
			const list = await this.inventory();
			const { devices, keys } = list;
			if (!keys || !(await this.canSign(list))) throw new Error('Matrix approval requires signing keys');
			const pending = devices.find((device) => device.deviceId === deviceId && device.status === 'pending');
			if (
				!pending ||
				pending.fingerprint !== fingerprint ||
				keys.device_keys[this.userId][deviceId]?.keys[`ed25519:${deviceId}`] !== fingerprint
			) {
				throw new Error('Pending Matrix device fingerprint mismatch');
			}
			await this.checkIdentity(this.userId, keys, this.pins(this.userId).master);
			// Keep unrelated pending keys out of the crypto machine.
			for (const device of devices) {
				if (device.status === 'pending' && device.deviceId !== deviceId) delete keys.device_keys[this.userId][device.deviceId];
			}
			const query = this.machine.queryKeysForUsers([new UserId(this.userId)]);
			await this.machine.markRequestAsSent(query.id, query.type, JSON.stringify(keys));
			const target = await this.machine.getDevice(new UserId(this.userId), new DeviceId(deviceId));
			try {
				if (!target || target.ed25519Key?.toBase64() !== fingerprint) throw new Error('Unaccepted Matrix device fingerprint');
				deviceFingerprint(target, keys.device_keys[this.userId][deviceId].keys);
				await this.submit(await target.verify());
			} finally {
				target?.free();
			}
		});
	}

	rename(deviceId: string, displayName: string): Promise<void> {
		return this.run(async () => {
			await this.request('renameDevice', { deviceId, displayName });
		});
	}

	revoke(deviceId: string): Promise<void> {
		return this.run(async () => {
			if (deviceId === this.machine.deviceId.toString()) throw new Error('Cannot revoke the current Matrix device');
			this.lastRoomDirectory = undefined;
			await this.request('revoke', { deviceId });
			await restoreIntent(`rc-matrix:${JSON.stringify([this.userId, deviceId])}`, null);
		});
	}

	private saveQueries() {
		const key = `${this.store}:queries`;
		if (this.pendingQueries.size) localStorage.setItem(key, JSON.stringify([...this.pendingQueries]));
		else localStorage.removeItem(key);
	}

	// A room-scoped Rust query may acknowledge only part of the tracked set. Keep account work until its own reply succeeds.
	private async rememberChanges(changed: string[], left: string[]) {
		if (!changed.length && !left.length) return;
		this.lastRoomDirectory = undefined;
		if (changed.length) {
			const tracked: Set<UserId> = await this.machine.trackedUsers();
			const known = new Set(Array.from(tracked, (id) => id.toString()));
			for (const user of changed) {
				if (user === this.userId || known.has(user)) this.pendingQueries.add(user);
				this.nextAudit.delete(user);
			}
		}
		for (const user of left) {
			this.pendingQueries.delete(user);
			this.nextAudit.delete(user);
		}
		this.saveQueries();
	}

	private async syncDevice(): Promise<string[]> {
		await this.enroll();
		const key = `${this.store}:sync`;
		let since = localStorage.getItem(key);
		let batch: DeviceOperations['sync']['result'];
		do {
			batch = await this.request('sync', since === null ? {} : { since });
			if (!batch.next_batch || (batch.limited && batch.next_batch === since)) throw new Error('Matrix sync cursor did not advance');
			const { changed, left } = batch.device_lists;
			const events = this.withheld.consume(batch.to_device.events);
			await this.machine.receiveSyncChanges(
				JSON.stringify(events),
				new DeviceLists(userIds(changed), userIds(left)),
				new Map(Object.entries(batch.device_one_time_keys_count)),
				new Set(batch.device_unused_fallback_key_types),
			);
			// Acknowledge only after both the keys and outstanding directory work survive a restart.
			await this.rememberChanges(changed, left);
			since = batch.next_batch;
			localStorage.setItem(key, since);
			if (events.length) this.backups.schedule();
		} while (batch.limited && !this.closed);
		await this.upload();
		return batch.tracked_users;
	}

	// Offline devices may have missed the only update for a changed identity.
	private async auditPeers(peers: string[]) {
		const now = Date.now();
		const due = peers.filter(
			(user) => this.pendingQueries.has(user) || (user !== this.userId && (this.nextAudit.get(user) ?? 0) <= now && this.pins(user).master),
		);
		if (!due.length) return;
		const directory = await this.queryDevices(due);
		for (const user of due) {
			try {
				await this.checkIdentity(user, directory, this.pins(user).master);
			} catch (error) {
				if (!(error instanceof MatrixIdentityChangedError)) throw error;
			}
			// A successful HTTP query can still contain keys that Rust refused to install.
			if (this.pendingQueries.has(user)) {
				await this.advertisedDevices(user, directory, user !== this.userId);
			}
			this.nextAudit.set(user, Date.now() + 60_000);
		}
		if (this.pendingQueries.size) {
			for (const user of due) this.pendingQueries.delete(user);
			this.saveQueries();
		}
	}

	sync(): Promise<void> {
		return this.run(async () => {
			const peers = await this.syncDevice();
			await this.exchangeKeys(undefined, true);
			await this.auditPeers(peers);
		});
	}

	encrypt(
		roomId: string,
		peers: string[],
		message: string | MatrixMediaContent,
		encryption: Encryption = { algorithm: MEGOLM_ALGORITHM },
		membership?: string,
		audience?: string,
		target?: string | MatrixReplyDestination,
	): Promise<Json> {
		return this.run(async () => {
			if (typeof target !== 'string') {
				const content = typeof message === 'string' ? { msgtype: 'm.text', body: message } : parseMatrixMedia(message);
				if (target === undefined) return this.encryptEvent(roomId, peers, encryption, membership, audience, 'm.room.message', content);
				const relation = matrixReplyRelation(target);
				const encrypted = await this.encryptEvent(roomId, peers, encryption, membership, audience, 'm.room.message', {
					...content,
					'm.relates_to': relation,
				});
				encrypted['m.relates_to'] = relation;
				return encrypted;
			}
			if (typeof message !== 'string' || !validMatrixEventId(target)) throw new Error('Invalid Matrix replacement');
			const relation = { rel_type: 'm.replace', event_id: target };
			const encrypted = await this.encryptEvent(roomId, peers, encryption, membership, audience, 'm.room.message', {
				'msgtype': 'm.text',
				'body': `* ${message}`,
				'm.new_content': { msgtype: 'm.text', body: message },
				'm.relates_to': relation,
			});
			encrypted['m.relates_to'] = relation;
			return encrypted;
		});
	}

	private async recipients(peers: string[], directory: Directory, channel: boolean, verification?: VerificationRecipient) {
		const targets = new Set<string>();
		let enrolling: Set<string> | undefined;
		for (const user of peers) {
			if (verification?.peer !== user) {
				const pins = await this.checkDevices(user, directory, targets, channel && user !== this.userId && !verification);
				if (!pins.master) (enrolling ??= new Set()).add(user);
				continue;
			}
			// A replacement identity may compare SAS, but cannot receive an ordinary room session.
			if (
				signingKey(directory.master_keys?.[user]) !== verification.master ||
				signingKey(directory.self_signing_keys?.[user]) !== verification.signing
			)
				throw new MatrixIdentityChangedError();
			for (const device of await this.advertisedDevices(user, directory)) {
				if (!device.signed) throw new Error('Unsigned Matrix verification device');
				targets.add(targetId(user, device.id));
			}
		}
		// Keep membership intact, but never claim or share keys for a member still setting up their first identity.
		const users = enrolling ? peers.filter((user) => !enrolling.has(user)) : peers;
		if (enrolling && users.length === 1) throw new Error('Matrix device is not signed by its owner');
		return { users, targets };
	}

	private async roomRecipients(
		roomId: string,
		peers: string[],
		membership?: string,
		audience?: string,
		verification?: VerificationRecipient,
	) {
		const scope =
			!verification && typeof audience === 'string' && /^[a-f0-9]{64}$/.test(audience)
				? JSON.stringify([roomId, audience, membership, peers])
				: undefined;
		const directory = await this.queryDevices(peers, scope);
		if (!directory.device_keys[this.userId]?.[this.machine.deviceId.toString()]) throw new Error('Matrix device pending or unavailable');
		const { users, targets } = await this.recipients(peers, directory, membership !== undefined, verification);
		// Never reuse a partial directory while another member is enrolling.
		const reusable = scope && users.length === peers.length ? { scope, directory } : undefined;
		return { users, targets, directory, reusable };
	}

	private async encryptEvent(
		roomId: string,
		peers: string[],
		encryption: Encryption,
		membership: string | undefined,
		audience: string | undefined,
		type: string,
		message: Json,
		verification?: VerificationRecipient,
	): Promise<Encrypted> {
		if (membership === undefined && peers.length !== 2) throw new Error('Expected a Matrix DM with two joined users');
		if (!peers.includes(this.userId) || new Set(peers).size !== peers.length) throw new Error('Invalid Matrix joined users');
		if (membership !== undefined && (typeof membership !== 'string' || !membership)) throw new Error('Missing Matrix channel membership');
		const config = settings(encryption);
		if (verification) {
			if (!isVerification(type, message)) throw new Error('Expected Matrix verification event');
			config.sharingStrategy = CollectStrategy.allDevices();
		}
		markMatrixUse(this.store);
		const room = new RoomId(roomId);
		await this.enroll();
		if (this.signingKeysMissing) {
			if (!(await this.hasSigningKeys())) throw new Error('Missing Matrix signing keys');
			this.signingKeysMissing = false;
		}
		const { users, targets, directory, reusable } = await this.roomRecipients(roomId, peers, membership, audience, verification);
		const claim = await this.machine.getMissingSessions(userIds(users));
		if (claim) await this.submit(claim);

		// Device changes and crossing the verification boundary each require a new session.
		const key = `${this.store}:membership:${roomId}`;
		const epoch = JSON.stringify([
			peers.map((user) => signingKey(directory.master_keys?.[user])),
			membership,
			verification ? `verification:${audience}` : audience,
			encryption.rotation_period_ms,
			encryption.rotation_period_msgs,
			[...targets].sort(),
		]);
		const now = Date.now();
		const prior = Number(localStorage.getItem(`${key}:started`));
		const lifetime = encryption.rotation_period_ms ?? 604800000;
		const rotate = localStorage.getItem(key) !== epoch || sessionExpired(prior, lifetime, now);
		const started = rotate ? now : prior;
		const shared = `${key}:shared`;
		if (rotate) {
			localStorage.removeItem(key);
			localStorage.removeItem(shared);
			if (!(await this.machine.invalidateGroupSession(room))) {
				// After reload, an outbound session in IndexedDB may not yet be active in memory.
				await this.machine.shareRoomKey(room, [], config);
				await this.machine.invalidateGroupSession(room);
			}
		}

		let requests;
		try {
			requests = roomKeyRequests(await this.machine.shareRoomKey(room, userIds(users), config), targets, rotate);
		} catch (error) {
			localStorage.removeItem(key);
			await this.machine.invalidateGroupSession(room);
			throw error;
		}
		// A transport failure must retry the exact encrypted transaction.
		if (rotate) {
			localStorage.setItem(`${key}:started`, String(started));
			localStorage.setItem(key, epoch);
		}
		for (const { share, body } of requests) await this.submit(share, body);
		if (sessionExpired(started, lifetime, Date.now())) {
			localStorage.removeItem(key);
			await this.machine.invalidateGroupSession(room);
			throw new Error('Matrix session expired during key distribution');
		}
		const encrypted: Encrypted = JSON.parse(await this.machine.encryptRoomEvent(room, type, JSON.stringify(message)));
		// Crossed Olm sessions can require a subset to be re-shared, but only for the same fully shared Megolm session.
		if (requests.length && targets.size && localStorage.getItem(shared) !== encrypted.session_id) {
			localStorage.removeItem(key);
			await this.machine.invalidateGroupSession(room);
			throw new Error('Incomplete Matrix room key distribution');
		}
		if (requests.length && !targets.size) localStorage.setItem(shared, encrypted.session_id);
		this.backups.schedule();
		this.lastRoomDirectory = reusable;
		return encrypted;
	}

	private async resolveSender(sender: string, fingerprint: string, verifiedDevice?: string): Promise<Pins['devices']> {
		const pins = await this.checkDevices(sender, await this.queryDevices([sender]));
		if (Object.values(pins.devices).includes(fingerprint)) return pins.devices;

		// Rust can authenticate a retired sibling from its inbound session. Keep that proof for history, never for key sharing.
		if (sender !== this.userId || !verifiedDevice || Object.hasOwn(pins.devices, verifiedDevice)) {
			throw new Error('Unexpected Matrix sender identity');
		}
		const devices = { ...pins.devices, [verifiedDevice]: fingerprint };
		localStorage.setItem(`${this.store}:trust:${sender}`, JSON.stringify({ ...pins, devices }));
		return devices;
	}

	private async checkMessageSender(
		event: MegolmEvent,
		roomId: string,
		curve: string,
		ed: string,
		source: string | undefined,
		verified: boolean,
	): Promise<string> {
		const {
			sender,
			content: { device_id, session_id },
		} = event;
		if (device_id !== undefined && (typeof device_id !== 'string' || (source && source !== device_id))) {
			throw new Error('Unexpected Matrix sender device');
		}
		const fingerprint = `${curve}:${ed}`;
		let { devices } = this.pins(sender);
		if (!this.recognizesSender(sender, devices, fingerprint) && this.recovery.verifiedSender(roomId, session_id, curve, ed) !== sender) {
			devices = await this.resolveSender(sender, fingerprint, verified ? source : undefined);
		}
		if (!source && device_id !== undefined) {
			const known = Object.keys(devices).find((id) => devices[id] === fingerprint);
			if (known && known !== device_id) throw new Error('Unexpected Matrix sender device');
		}
		return fingerprint;
	}

	private async readMessage(
		room: RoomId,
		encoded: string,
		event: MegolmEvent,
		target?: string,
		thread?: string,
		replyTo?: string,
	): Promise<DecryptedMessage> {
		const policy = new DecryptionSettings(TrustRequirement.Untrusted);
		const result = await this.machine.decryptRoomEvent(encoded, room, policy).catch((error: unknown) => {
			if (
				error instanceof MegolmDecryptionError &&
				[DecryptionErrorCode.MissingRoomKey, DecryptionErrorCode.UnknownMessageIndex].includes(error.code)
			) {
				throw new MissingRoomKeyError(error.code === DecryptionErrorCode.UnknownMessageIndex ? 'history' : 'delayed');
			}
			throw error;
		});
		const { type, content }: { type: unknown; content?: Json } = JSON.parse(result.event);
		const { code, color } = result.shieldState(true);
		if (code === ShieldStateCode.MismatchedSender) {
			throw new Error('Unexpected Matrix sender');
		}
		const {
			sender,
			content: { sender_key, device_id },
		} = event;
		const { senderCurve25519Key: curve, senderClaimedEd25519Key: ed } = result;
		if (!ed) throw new Error('Missing Matrix sender identity');
		if (result.sender.toString() !== sender || (sender_key !== undefined && sender_key !== curve))
			throw new Error('Unexpected Matrix sender');
		const roomId = room.toString();
		const replacement = readReplacement(type, content, target);
		const verification = content && isVerification(type, content);
		const binding = relationBinding(content, event.event_id, type === 'm.room.message' && !verification, target, thread, replyTo);
		if (verification) {
			const fingerprint = `${curve}:${ed}`;
			await observeMegolmEvent(this.userId, roomId, event, fingerprint);
			const source = result.senderDevice?.toString() ?? device_id;
			if (
				sender === this.userId ||
				(source !== undefined && typeof source !== 'string') ||
				(device_id !== undefined && device_id !== source)
			) {
				return { verification: false };
			}
			const { event_id, origin_server_ts } = event;
			return {
				verification: this.verifier.inbox.receive(roomId, source, fingerprint, this.userId, {
					sender,
					event_id,
					origin_server_ts,
					type,
					content,
				}),
			};
		}
		if (code === ShieldStateCode.VerificationViolation) throw new Error('Unexpected Matrix sender');
		if (type !== 'm.room.message' || typeof content?.body !== 'string') {
			throw new Error('Unsupported Matrix message');
		}
		const fingerprint = await this.checkMessageSender(
			event,
			roomId,
			curve,
			ed,
			result.senderDevice?.toString(),
			color === ShieldColor.None,
		);
		const message = replacement ?? (content.msgtype === 'm.text' ? content.body : parseMatrixMedia(content));
		await observeMegolmEvent(this.userId, roomId, event, fingerprint, binding, replyTo);
		// Older Matrix clients included the quoted text for readers without rich replies.
		if (replyTo && typeof message === 'string') return message.replace(/^> (?:\* )?<@[^>\n]+>[^\n]*\n(?:> [^\n]*\n)*\n/, '');
		return message;
	}

	private async missingReason(roomId: string, event: MegolmEvent, absentFrom?: string): Promise<MissingKeyReason> {
		const notice = this.withheld.reason(roomId, event);
		if (notice) return notice;
		const version = this.backupVersion || absentFrom ? await this.recovery.version() : undefined;
		if (this.backupVersion && this.backupVersion !== version) return 'recovery';

		// The same session can contain both earlier history and a new message still awaiting delivery.
		const sent = event.origin_server_ts;
		if (sent <= 0) return 'delayed';
		if (sent < Number(localStorage.getItem(`${this.store}:history:reset`))) return 'before-reset';
		if (version && absentFrom === version && sent < Number(localStorage.getItem(`${this.store}:history:backup:${version}`)))
			return 'not-backed-up';
		return 'delayed';
	}

	decrypt(roomId: string, source: Json, syncIfMissing = true): Promise<DecryptedMessage> {
		// Keep the event binding and the bytes passed to Rust identical across queued work and delayed keys.
		const content = { ...(source.content as Json) };
		const relation = content['m.relates_to'] as Json | undefined;
		const outer = relation?.rel_type === 'm.replace' ? { ...relation } : undefined;
		const isThread = relation?.rel_type === 'm.thread';
		const thread = isThread && typeof source.event_id === 'string' ? matrixThreadTarget(relation, source.event_id) : undefined;
		if (isThread && !thread) return Promise.reject(new Error('Invalid Matrix thread root'));
		// Rust can merge the outer relation into the decrypted content. Only an inner copy authenticates the target.
		const replyTo = typeof source.event_id === 'string' ? matrixReplyTarget(relation, source.event_id) : undefined;
		if (outer || isThread || replyTo) delete content['m.relates_to'];
		const event: Json = { ...source, content };
		return this.run(async () => {
			if (
				event.type !== ENCRYPTED ||
				(event.room_id !== undefined && event.room_id !== roomId) ||
				content.algorithm !== MEGOLM_ALGORITHM ||
				typeof event.event_id !== 'string' ||
				!event.event_id.startsWith('$') ||
				event.event_id.length < 2 ||
				!Number.isSafeInteger(event.origin_server_ts) ||
				typeof content.ciphertext !== 'string' ||
				typeof event.sender !== 'string'
			) {
				throw new Error('Invalid Matrix encrypted event');
			}
			const sessionId = content.session_id;
			if (typeof sessionId !== 'string') throw new Error('Missing Matrix session');
			const target = replacementTarget(outer, event.event_id);
			const encoded = JSON.stringify(event);
			const room = new RoomId(roomId);
			const read = () => this.readMessage(room, encoded, event as MegolmEvent, target, thread, replyTo);
			try {
				return await read();
			} catch (error) {
				if (!(error instanceof MissingRoomKeyError)) throw error;
				let { reason } = error;
				if (syncIfMissing) {
					await this.syncDevice();
					try {
						return await read();
					} catch (retry) {
						if (!(retry instanceof MissingRoomKeyError)) throw retry;
						reason = retry.reason;
					}
				}
				const key = targetId(roomId, sessionId);
				const now = Date.now();
				let lookup = this.missing.get(key);
				if (!lookup || lookup.until <= now) {
					for (const [id, { until }] of this.missing) if (until <= now) this.missing.delete(id);
					lookup = { until: now + 30000 };
					this.missing.set(key, lookup);
					const result = await this.recovery.restoreSession(roomId, sessionId);
					if (result === 'restored') return read();
					if (result === 'absent') lookup.absentFrom = await this.recovery.version();
					const senderKey = content.sender_key;
					if (reason === 'delayed' && typeof senderKey === 'string') {
						await this.exchangeKeys({ type: 'missing', roomId, sessionId, senderKey, event }, true);
					}
				}
				if (reason === 'delayed') reason = await this.missingReason(roomId, event as MegolmEvent, lookup.absentFrom);
				throw reason === error.reason ? error : new MissingRoomKeyError(reason);
			}
		});
	}
}
