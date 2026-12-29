import {
	CollectStrategy,
	DecryptedToDeviceEvent,
	DecryptionErrorCode,
	DecryptionSettings,
	DeviceId,
	DeviceLists,
	LocalTrust,
	MegolmDecryptionError,
	OwnUserIdentity,
	RoomId,
	ToDeviceRequest,
	TrustRequirement,
	type Device,
	type OlmMachine,
} from '@matrix-org/matrix-sdk-crypto-wasm';

import type { MatrixRecovery } from './MatrixRecovery.js';
import type { DeviceOperations, MatrixRequest } from './MatrixRequest.js';
import { verifySeeds } from './MatrixSecrets.js';

type Json = Record<string, unknown>;
type Control = Extract<DeviceOperations['controlSend']['body'], { type: 'm.room.encrypted' | 'm.secret.request' | 'm.room_key_request' }>;
type ControlContent<K extends Control['type']> = Extract<Control, { type: K }>['messages'][string][string];
type Secret = Extract<ControlContent<'m.secret.request'>, { action: 'request' }>['name'];
type Key = { keys: Record<string, string> };
type Directory = {
	device_keys: Record<string, Record<string, Key>>;
	master_keys: Record<string, Key>;
	self_signing_keys: Record<string, Key>;
	user_signing_keys: Record<string, Key>;
};
type Missing = { type: 'missing'; roomId: string; sessionId: string; senderKey: string; event: Json };
type Action = { type: 'request' } | { type: 'provide'; deviceId: string } | Missing;
type State = { received: boolean; requests: string[]; hasBackupKey: boolean };
type RequestSet = { expires: number; ids: Record<string, string> };
type Pending = { incoming: Map<string, RequestSet>; outgoing?: RequestSet };

const secret = 'm.secret.request';
const backup = 'm.megolm_backup.v1';
const roomRequest = 'm.room_key_request';
const encrypted = 'm.room.encrypted';
const signingNames = ['m.cross_signing.master', 'm.cross_signing.self_signing', 'm.cross_signing.user_signing'];
const names = new Set([...signingNames, backup]);
const handoffDuration = 15_000;
const requestSet = (): RequestSet => ({ expires: Date.now() + 10 * 60 * 1000, ids: {} });
const publicKey = (key?: Key) => key && Object.values(key.keys)[0];

export class MatrixGossip {
	private readonly user: string;

	private readonly id: string;

	private readonly store: string;

	// Authorization lasts for one comparison, not for the lifetime of a verified device.
	private handoff?: {
		deviceId: string;
		fingerprint: string;
		master: string;
		expires: number;
		remaining?: Set<string>;
		starting: boolean;
	};

	constructor(
		private readonly machine: OlmMachine,
		private readonly request: MatrixRequest,
		private readonly recovery: MatrixRecovery,
	) {
		this.user = machine.userId.toString();
		this.id = machine.deviceId.toString();
		this.store = `rc-matrix:${JSON.stringify([this.user, this.id])}`;
	}

	verified(deviceId: string, fingerprint: string, master: string, canSign: boolean): void {
		this.handoff = {
			deviceId,
			fingerprint,
			master,
			expires: Date.now() + handoffDuration,
			starting: true,
			remaining: canSign ? new Set(signingNames) : undefined,
		};
	}

	get startingHandoff(): boolean {
		return Boolean(this.handoff?.starting && this.handoff.expires > Date.now());
	}

	get signingTransferPending(): boolean {
		return Boolean(this.handoff && !this.handoff.remaining && this.handoff.expires > Date.now());
	}

	private async refresh(keys: Directory, siblings: Map<string, Device>): Promise<void> {
		const devices = keys.device_keys[this.user];
		const master = publicKey(keys.master_keys[this.user]);
		const previous = await this.machine.getIdentity(this.machine.userId);
		try {
			if (!master || !devices?.[this.id] || (previous && publicKey(JSON.parse(previous.masterKey)) !== master)) {
				throw new Error('Matrix gossip identity changed');
			}
		} finally {
			previous?.free();
		}
		const query = this.machine.queryKeysForUsers([this.machine.userId]);
		await this.machine.markRequestAsSent(query.id, query.type, JSON.stringify(keys));
		const identity = await this.machine.getIdentity(this.machine.userId);
		try {
			if (
				!(identity instanceof OwnUserIdentity) ||
				identity.hasVerificationViolation() ||
				!(await identity.trustsOurOwnDevice()) ||
				publicKey(JSON.parse(identity.masterKey)) !== master ||
				publicKey(JSON.parse(identity.selfSigningKey)) !== publicKey(keys.self_signing_keys[this.user]) ||
				publicKey(JSON.parse(identity.userSigningKey)) !== publicKey(keys.user_signing_keys[this.user])
			)
				throw new Error('Unaccepted Matrix gossip identity');
		} finally {
			identity?.free();
		}

		for (const [id, advertised] of Object.entries(devices)) {
			const device: Device | undefined = await this.machine.getDevice(this.machine.userId, new DeviceId(id));
			if (device?.isDehydrated) {
				device.free();
				continue;
			}
			if (device) siblings.set(id, device);
			if (
				!device ||
				device.isBlacklisted() ||
				device.isDeleted() ||
				!device.isCrossSignedByOwner() ||
				device.curve25519Key?.toBase64() !== advertised.keys[`curve25519:${id}`] ||
				device.ed25519Key?.toBase64() !== advertised.keys[`ed25519:${id}`]
			)
				throw new Error('Unverified Matrix gossip device');
		}
		siblings.get(this.id)?.free();
		siblings.delete(this.id);
	}

	private async claim(id: string): Promise<void> {
		const claim = await this.machine.getMissingSessions([this.machine.userId]);
		if (!claim || !JSON.parse(claim.body).one_time_keys[this.user]?.[id]) return;
		const result = await this.request('claim', { one_time_keys: { [this.user]: { [id]: 'signed_curve25519' } } });
		await this.machine.markRequestAsSent(claim.id, claim.type, JSON.stringify(result));
	}

	private async send<K extends Control['type']>(
		type: K,
		content: ControlContent<K>,
		targets: Iterable<string>,
		txnId: string = crypto.randomUUID(),
	): Promise<void> {
		const messages: Record<string, typeof content> = {};
		for (const id of targets) messages[id] = content;
		if (Object.keys(messages).length) await this.request('controlSend', { type, txnId, messages: { [this.user]: messages } } as Control);
	}

	private async outgoing(type: string): Promise<ToDeviceRequest[]> {
		return (await this.machine.outgoingRequests()).filter(
			(item): item is ToDeviceRequest => item instanceof ToDeviceRequest && item.event_type === type,
		);
	}

	private async ask(siblings: Map<string, Device>, verifiedDevice?: string): Promise<RequestSet> {
		if (!siblings.size) throw new Error('No active Matrix sibling');
		const requested = requestSet();
		const status = await this.machine.crossSigningStatus();
		const missing = new Set<Secret>();
		if (!status.hasMaster) missing.add('m.cross_signing.master');
		if (!status.hasSelfSigning) missing.add('m.cross_signing.self_signing');
		if (!status.hasUserSigning) missing.add('m.cross_signing.user_signing');
		if (!verifiedDevice && (await this.recovery.stale())) missing.add(backup);

		// Rust permits only one outstanding request per name in IndexedDB, including requests queued by verification.
		const requestKey = (name: string) => `${this.store}:${name === backup ? 'backup' : name}-request`;
		let queued = await this.outgoing(secret);
		if (
			[...missing].some((name) => !localStorage.getItem(requestKey(name))) &&
			!queued.some((item) => JSON.parse(item.body).messages[this.user]?.['*']?.action === 'request')
		) {
			await this.machine.requestMissingSecretsIfNeeded();
			queued = await this.outgoing(secret);
		}
		for (const item of queued) {
			const content = JSON.parse(item.body).messages[this.user]?.['*'];
			if (content?.action !== 'request' || !names.has(content.name)) continue;
			localStorage.setItem(requestKey(content.name), content.request_id);
			await this.machine.markRequestAsSent(item.id, item.type, '{}');
		}
		for (const name of missing) {
			const id = localStorage.getItem(requestKey(name));
			if (!id) throw new Error('Enter the replacement Matrix recovery key');
			requested.ids[name] = id;
		}
		for (const name of missing) {
			await this.send(
				secret,
				{ action: 'request', requesting_device_id: this.id, request_id: requested.ids[name], name },
				verifiedDevice ? [verifiedDevice] : siblings.keys(),
			);
		}
		return requested;
	}

	private async signingKeys(keys: Directory) {
		const exported = await this.machine.exportCrossSigningKeys();
		const master = exported?.masterKey;
		const selfSigning = exported?.self_signing_key;
		const userSigning = exported?.userSigningKey;
		if (!master || !selfSigning || !userSigning) throw new Error('Missing Matrix signing keys');
		await verifySeeds({ master, selfSigning, userSigning }, this.user, keys);
		return { master, selfSigning, userSigning };
	}

	private async provide(id: string, device: Device | undefined, requested: RequestSet | undefined, keys: Directory): Promise<void> {
		if (!device?.isCrossSigningTrusted() || !requested) throw new Error('No trusted Matrix secret request');
		const { master, selfSigning, userSigning } = await this.signingKeys(keys);
		const values: Record<string, string> = {
			'm.cross_signing.master': master,
			'm.cross_signing.self_signing': selfSigning,
			'm.cross_signing.user_signing': userSigning,
		};
		if (requested.ids[backup]) {
			if (!(await this.recovery.hasBackup()) || (await this.recovery.stale())) throw new Error('Missing current Matrix backup key');
			const key = (await this.machine.getBackupKeys()).decryptionKey;
			if (!key) throw new Error('Missing Matrix backup key');
			values[backup] = key.toBase64();
		}
		await this.claim(id);
		for (const [name, request_id] of Object.entries(requested.ids)) {
			const payload = await device.encryptToDeviceEvent(
				'm.secret.send',
				{ request_id, secret: values[name] },
				CollectStrategy.onlyTrustedDevices(),
			);
			const { algorithm, sender_key, ciphertext } = JSON.parse(payload);
			await this.send(encrypted, { algorithm, sender_key, ciphertext }, [id]);
		}
	}

	private async missing(action: Missing, siblings: Map<string, Device>): Promise<void> {
		const { event, roomId, sessionId, senderKey } = action;
		if (!siblings.size || !(event.content as Json)?.ciphertext) return;
		this.machine.roomKeyRequestsEnabled = true;
		try {
			await this.machine.decryptRoomEvent(JSON.stringify(event), new RoomId(roomId), new DecryptionSettings(TrustRequirement.Untrusted));
		} catch (error) {
			if (!(error instanceof MegolmDecryptionError && error.code === DecryptionErrorCode.MissingRoomKey)) throw error;
		} finally {
			this.machine.roomKeyRequestsEnabled = false;
		}
		for (const item of await this.outgoing(roomRequest)) {
			const content = JSON.parse(item.body).messages[this.user]?.['*'];
			const body = content?.body;
			if (content?.action !== 'request' || body?.room_id !== roomId || body.session_id !== sessionId || body.sender_key !== senderKey)
				continue;
			await this.send(roomRequest, content, siblings.keys(), item.txn_id);
			await this.machine.markRequestAsSent(item.id, item.type, '{}');
		}
	}

	private async forward(event: Json, device: Device): Promise<void> {
		// Directory approval alone must never release history without interactive trust.
		if (!device.isLocallyTrusted() || !device.isCrossSigningTrusted()) return;
		const id = device.deviceId.toString();
		await this.claim(id);
		const previous = new Set((await this.outgoing(encrypted)).map((item) => item.id));
		this.machine.roomKeyForwardingEnabled = true;
		try {
			await this.machine.receiveSyncChangesMsc4186(JSON.stringify([event]), new DeviceLists(), new Map());
		} finally {
			this.machine.roomKeyForwardingEnabled = false;
		}
		for (const item of await this.outgoing(encrypted)) {
			if (previous.has(item.id)) continue;
			const content = JSON.parse(item.body).messages[this.user]?.[id];
			if (!content) continue;
			const { algorithm, sender_key, ciphertext } = content;
			await this.send(encrypted, { algorithm, sender_key, ciphertext }, [id], item.txn_id);
			await this.machine.markRequestAsSent(item.id, item.type, '{}');
		}
	}

	private async receive(event: Json, siblings: Map<string, Device>, requested?: RequestSet): Promise<void> {
		const content = event.content as Json;
		let sender: Device | undefined;
		for (const device of siblings.values()) {
			if (device.curve25519Key?.toBase64() === content.sender_key) {
				sender = device;
				break;
			}
		}
		const recipient = this.machine.identityKeys.curve25519.toBase64();
		if (
			!sender ||
			content.algorithm !== 'm.olm.v1.curve25519-aes-sha2' ||
			!(content.ciphertext as Json)?.[recipient] ||
			Object.keys(content.ciphertext as Json).length !== 1
		)
			throw new Error('Invalid Matrix gossip envelope');
		// An approved device can explicitly request signing keys before it trusts its own master.
		const trust = sender.localTrustState;
		const bootstrap = !sender.isCrossSigningTrusted() && !sender.isLocallyTrusted();
		if (bootstrap && !requested) throw new Error('Untrusted Matrix gossip sender');
		if (bootstrap) await sender.setLocalTrust(LocalTrust.Verified);
		let item: unknown;
		try {
			[item] = await this.machine.receiveSyncChangesMsc4186(JSON.stringify([event]), new DeviceLists(), new Map());
		} finally {
			if (bootstrap) await sender.setLocalTrust(trust);
		}
		if (!(item instanceof DecryptedToDeviceEvent)) return;
		const info = item.encryptionInfo;
		const payload = JSON.parse(item.rawEvent);
		if (
			info.senderDevice?.toString() !== sender.deviceId.toString() ||
			info.sender.toString() !== this.user ||
			info.senderCurve25519Key !== content.sender_key ||
			payload.sender !== this.user ||
			payload.recipient !== this.user ||
			payload.keys.ed25519 !== sender.ed25519Key?.toBase64()
		)
			throw new Error('Mismatched Matrix gossip sender');
		if (payload.type !== 'm.secret.send' || !requested) return;
		const { name, request_id } = payload.content;
		if (name !== backup && names.has(name) && requested.ids[name] === request_id) delete requested.ids[name];
	}

	private async finish(requested: RequestSet, keys: Directory): Promise<boolean> {
		// Rust persists received secrets before the live backup check. A failed network read must not consume the only Olm reply.
		const status = await this.machine.crossSigningStatus();
		if (!status.hasMaster || !status.hasSelfSigning || !status.hasUserSigning) return false;
		if (requested.ids[backup]) {
			const inbox: Set<string> = await this.machine.getSecretsFromInbox(backup);
			if (!inbox.size) return false;
			const [value] = inbox;
			await this.recovery.acceptBackup(value);
			await this.machine.deleteSecretsFromInbox(backup);
		}
		const { master, selfSigning, userSigning } = await this.signingKeys(keys);
		await this.machine.importCrossSigningKeys(master, selfSigning, userSigning);
		return true;
	}

	private async cancel(siblings: Map<string, Device>): Promise<void> {
		for (const item of await this.machine.outgoingRequests()) {
			if (!(item instanceof ToDeviceRequest) || (item.event_type !== secret && item.event_type !== roomRequest)) continue;
			const content = JSON.parse(item.body).messages[this.user]?.['*'];
			if (content?.action !== 'request_cancellation') continue;
			const { action, request_id, requesting_device_id } = content;
			await this.send(item.event_type, { action, request_id, requesting_device_id }, siblings.keys(), item.txn_id);
			await this.machine.markRequestAsSent(item.id, item.type, '{}');
		}
	}

	private async processEvents(events: Json[], siblings: Map<string, Device>, pending: Pending): Promise<void> {
		for (const event of events) {
			if (event.sender !== this.user) throw new Error('Invalid Matrix gossip account');
			if (event.type === encrypted) {
				await this.receive(event, siblings, pending.outgoing);
				continue;
			}
			const { action: kind, requesting_device_id: id, request_id, name } = event.content as Record<string, string>;
			const device = siblings.get(id);
			if (!device || !request_id) throw new Error('Invalid Matrix gossip requester');
			if (event.type === roomRequest) {
				if (kind === 'request') await this.forward(event, device);
				continue;
			}
			if (event.type !== secret || !device.isCrossSigningTrusted()) continue;
			const requests = pending.incoming.get(id) ?? requestSet();
			if (kind === 'request' && names.has(name)) requests.ids[name] = request_id;
			if (kind === 'request_cancellation') {
				for (const [type, value] of Object.entries(requests.ids)) if (value === request_id) delete requests.ids[type];
			}
			if (Object.keys(requests.ids).length) pending.incoming.set(id, requests);
			else pending.incoming.delete(id);
		}
	}

	async step(keys: Json, events: Json[], action?: Action): Promise<State> {
		const directory = keys as Directory;
		const key = `${this.store}:gossip:${publicKey(directory.master_keys[this.user])}`;
		const saved = localStorage.getItem(key);
		if (!events.length && !action && !saved && !this.startingHandoff) {
			return { received: false, requests: [], hasBackupKey: await this.recovery.hasBackup() };
		}
		const siblings = new Map<string, Device>();
		try {
			await this.refresh(directory, siblings);
			return await this.exchange(directory, key, saved, siblings, events, action);
		} finally {
			for (const device of siblings.values()) device.free();
		}
	}

	private async transferSigningKeys(directory: Directory, siblings: Map<string, Device>, pending: Pending): Promise<void> {
		const transfer = this.handoff;
		if (!transfer) return;
		const { deviceId, fingerprint, master, expires, remaining, starting } = transfer;
		const device = siblings.get(deviceId);
		if (
			expires <= Date.now() ||
			publicKey(directory.master_keys[this.user]) !== master ||
			!device?.isLocallyTrusted() ||
			!device.isCrossSigningTrusted() ||
			device.ed25519Key?.toBase64() !== fingerprint
		) {
			this.handoff = undefined;
			return;
		}

		transfer.starting = false;
		if (!remaining) {
			if (starting && !pending.outgoing) pending.outgoing = await this.ask(siblings, deviceId);
			return;
		}

		// Requests may arrive in separate syncs. Never include a backup key in an automatic reply.
		const request = pending.incoming.get(deviceId);
		if (!request) return;
		const ids = Object.fromEntries(Object.entries(request.ids).filter(([name]) => remaining.has(name)));
		const requested = Object.keys(ids);
		if (!requested.length) return;
		await this.provide(deviceId, device, { ids, expires }, directory);
		for (const name of requested) {
			delete request.ids[name];
			remaining.delete(name);
		}
		if (!Object.keys(request.ids).length) pending.incoming.delete(deviceId);
		if (!remaining.size) this.handoff = undefined;
	}

	private async exchange(
		directory: Directory,
		key: string,
		saved: string | null,
		siblings: Map<string, Device>,
		events: Json[],
		action?: Action,
	): Promise<State> {
		const pending: Pending = { incoming: new Map() };
		if (saved) {
			const { incoming, outgoing } = JSON.parse(saved);
			for (const [id, request] of incoming) {
				if (siblings.has(id) && request.expires > Date.now()) pending.incoming.set(id, request);
			}
			if (outgoing?.expires > Date.now()) pending.outgoing = outgoing;
		}
		let received = false;
		await this.processEvents(events, siblings, pending);
		if (pending.outgoing && (await this.finish(pending.outgoing, directory))) {
			delete pending.outgoing;
			received = true;
		}
		if (received || action?.type === 'request' || action?.type === 'provide') this.handoff = undefined;
		else await this.transferSigningKeys(directory, siblings, pending);
		if (action?.type === 'request') {
			const requested = await this.ask(siblings);
			if (Object.keys(requested.ids).length) pending.outgoing = requested;
		}
		if (action?.type === 'provide') {
			await this.provide(action.deviceId, siblings.get(action.deviceId), pending.incoming.get(action.deviceId), directory);
			pending.incoming.delete(action.deviceId);
		}
		if (action?.type === 'missing') await this.missing(action, siblings);
		if (pending.outgoing || pending.incoming.size)
			localStorage.setItem(key, JSON.stringify({ incoming: [...pending.incoming], outgoing: pending.outgoing }));
		else localStorage.removeItem(key);
		if (events.length) await this.cancel(siblings);
		return { received, requests: [...pending.incoming.keys()], hasBackupKey: await this.recovery.hasBackup() };
	}
}
