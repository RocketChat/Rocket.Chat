import {
	BackupDecryptionKey,
	OlmMachine,
	OwnUserIdentity,
	RoomId,
	SignatureState,
	ToDeviceRequest,
	type BackupKeys,
	type InboundGroupSession,
	type RoomKeyCounts,
	type RoomKeyImportResult,
	type SignatureVerification,
} from '@matrix-org/matrix-sdk-crypto-wasm';

import { MatrixOffline } from './MatrixOffline.js';
import {
	journalKey,
	recoveryJournal,
	unwrapJournal,
	wrapJournal,
	type Backup,
	type Receipt,
	type Rotation,
	type Setup,
} from './MatrixRecoveryJournal.js';
import type { DeviceOperations, MatrixRequest } from './MatrixRequest.js';
import { restoreIntent } from './MatrixRestoreJournal.js';
import { seal, unseal, verifySeeds, type Seeds } from './MatrixSecrets.js';

type Json = Record<string, unknown>;
type Key = { keys: Record<string, string> };
type Directory = {
	master_keys: Record<string, Key>;
	self_signing_keys: Record<string, Key>;
	user_signing_keys: Record<string, Key>;
};
type Snapshot = Receipt & { version: string; digest: string };
export type MatrixRecoveryProof = Snapshot & { total: number; vault: string };
type Stored = { version: string; key: BackupDecryptionKey; proofKey: CryptoKey; hydration: string };
type Rooms = DeviceOperations['backupKeys']['body']['rooms'];
type Session = Rooms[string]['sessions'][string];
type RoomKey = {
	algorithm: string;
	session_key: string;
	sender_key: string;
	sender_claimed_keys: { ed25519: string };
	forwarding_curve25519_key_chain: string[];
};
type Exported = RoomKey & { room_id: string; session_id: string };
type Copy = { key: RoomKey; index: number; sender: string | null; verified: boolean; forwards: number };
type Copies = { winner: Copy; earlier?: Copy };
type Inventory = Map<string, Copies>;
type Page = DeviceOperations['restoreKeys']['result'];
type Scan = { ids: Map<string, string[]>; inventory?: Inventory; restore: boolean };

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const decode = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
const encode = (buffer: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/=+$/, '');
const publicKey = (key?: Key) => key && Object.values(key.keys)[0];
const pair = (room: string, session: string) => JSON.stringify([room, session]);

// Limit pending WebCrypto work to a fraction of a page, even when a room has years of keys.
async function forSessions(rooms: Rooms, visit: (room: string, session: string, entry: Session) => Promise<void>) {
	const pending: Promise<void>[] = [];
	try {
		for (const [room, { sessions }] of Object.entries(rooms)) {
			for (const [session, entry] of Object.entries(sessions)) {
				pending.push(visit(room, session, entry));
				if (pending.length === 32) {
					await Promise.all(pending);
					pending.length = 0;
				}
			}
		}
	} catch (error) {
		await Promise.allSettled(pending);
		throw error;
	}
	if (pending.length) await Promise.all(pending);
}

function sameOrigin(a: RoomKey, b: RoomKey): boolean {
	return a.algorithm === b.algorithm && a.sender_key === b.sender_key && a.sender_claimed_keys.ed25519 === b.sender_claimed_keys.ed25519;
}

function sameKey(a: RoomKey, b: RoomKey): boolean {
	return (
		sameOrigin(a, b) &&
		a.session_key === b.session_key &&
		JSON.stringify(a.forwarding_curve25519_key_chain) === JSON.stringify(b.forwarding_curve25519_key_chain)
	);
}

function sameCopy(a?: Copy, b?: Copy): boolean {
	if (!a || !b) return a === b;
	return a.index === b.index && a.verified === b.verified && a.forwards === b.forwards && a.sender === b.sender && sameKey(a.key, b.key);
}

function canonical(value: Json) {
	return JSON.stringify(value, (_, item: unknown) => {
		if (!item || Array.isArray(item) || typeof item !== 'object') return item;
		return Object.fromEntries(
			Object.keys(item)
				.sort()
				.map((name) => [name, (item as Json)[name]]),
		);
	});
}

function receipt({ count, etag }: Json, expected?: Receipt): Receipt {
	if (
		typeof count !== 'number' ||
		!Number.isSafeInteger(count) ||
		count < 0 ||
		typeof etag !== 'string' ||
		!etag ||
		(expected && (expected.count !== count || expected.etag !== etag))
	) {
		throw new Error('Matrix backup snapshot changed');
	}
	return { count, etag };
}

async function digest(ids: string[][]): Promise<string> {
	ids.sort(([r, s], [t, u]) => {
		if (r !== t) return r < t ? -1 : 1;
		if (s === u) return 0;
		return s < u ? -1 : 1;
	});
	return sha256(JSON.stringify(ids));
}

async function sha256(value: string) {
	const hash = await crypto.subtle.digest('SHA-256', encoder.encode(value));
	return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Existing vaults and verified gossip recipients must obtain the same independent key without redistributing the recovery code.
async function stored(key: BackupDecryptionKey, version: string, expected?: string): Promise<Stored> {
	const raw = decode(key.toBase64());
	const material = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey', 'deriveBits']);
	raw.fill(0);
	const params = { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(version) };
	const [proofKey, secret] = await Promise.all([
		crypto.subtle.deriveKey(
			{ ...params, info: encoder.encode('org.rocket.chat.matrix.session-proof.v1') },
			material,
			{ name: 'AES-GCM', length: 256 },
			false,
			['encrypt', 'decrypt'],
		),
		crypto.subtle.deriveBits({ ...params, info: encoder.encode('org.rocket.chat.matrix.dehydration.v1') }, material, 256),
	]);
	const hydration = encode(secret);
	new Uint8Array(secret).fill(0);
	if (expected !== undefined && expected !== hydration) throw new Error('Matrix offline device key mismatch');
	return { key, version, proofKey, hydration };
}

// Matrix backup encryption protects confidentiality, but anyone with its public key could insert a session.
function authenticatedData(user: string, room: string, session: string, entry: Session) {
	const {
		first_message_index,
		forwarded_count,
		is_verified,
		session_data: { ephemeral, mac, ciphertext },
	} = entry;
	return encoder.encode(
		JSON.stringify([user, room, session, first_message_index, forwarded_count, is_verified, ephemeral, mac, ciphertext]),
	);
}

function decrypt(key: BackupDecryptionKey, { ephemeral, mac, ciphertext }: Session['session_data']): RoomKey {
	return JSON.parse(key.decryptV1(ephemeral, mac, ciphertext)) as RoomKey;
}

export class MatrixRotationChangedError extends Error {
	constructor() {
		super('Matrix rotation changed');
	}
}

export class MatrixRecovery {
	private readonly user: string;

	private readonly store: string;

	private local?: Stored | null;

	private readonly offline: MatrixOffline;

	private audit?: Snapshot & { total: number };

	constructor(
		private readonly machine: OlmMachine,
		private readonly request: MatrixRequest,
		private readonly lookupSender?: (curve: string, ed: string) => string | undefined,
	) {
		this.user = machine.userId.toString();
		this.offline = new MatrixOffline(machine, request);
		this.store = `rc-matrix:${JSON.stringify([this.user, machine.deviceId.toString()])}`;
	}

	private async load(): Promise<Stored | null> {
		if (this.local === undefined) {
			const { backupVersion, decryptionKey }: BackupKeys = await this.machine.getBackupKeys();
			// Rust enables any persisted backup on startup, including a retired key.
			if (backupVersion === '' && (await this.machine.isBackupEnabled())) await this.machine.disableBackup();
			this.local = backupVersion && decryptionKey ? await stored(decryptionKey, backupVersion) : null;
		}
		return this.local;
	}

	async hasBackup(): Promise<boolean> {
		return Boolean(await this.load());
	}

	async version(): Promise<string | undefined> {
		return (await this.load())?.version;
	}

	private async liveBackup(): Promise<Backup | undefined> {
		const { backup } = await this.request('getRecovery', {});
		return backup;
	}

	async stale(): Promise<boolean> {
		return (await this.version()) !== (await this.liveBackup())?.version;
	}

	async invalidate(): Promise<void> {
		await recoveryJournal(this.store, null);
		await restoreIntent(this.store, null);
		this.audit = undefined;
		this.local = null;
		await this.offline.clear();
		await this.machine.disableBackup();
		// Rust retains the decryption key for gossip and exposes no delete operation. An empty version cannot name a vault.
		if ((await this.machine.getBackupKeys()).decryptionKey) {
			await this.machine.saveBackupDecryptionKey(BackupDecryptionKey.createRandomKey(), '');
		}
	}

	private async reserveQueuedRequest(storage: string): Promise<boolean> {
		for (const item of await this.machine.outgoingRequests()) {
			if (!(item instanceof ToDeviceRequest) || item.event_type !== 'm.secret.request') continue;
			const content = JSON.parse(item.body).messages[this.user]?.['*'];
			if (content?.action !== 'request' || content.name !== 'm.megolm_backup.v1') continue;
			localStorage.setItem(storage, content.request_id);
			await this.machine.markRequestAsSent(item.id, item.type, '{}');
			return true;
		}
		return false;
	}

	// Rust accepts backup gossip only for a known request. It cannot issue a duplicate or request a key once one is stored.
	private async reserveBackupRequest(): Promise<void> {
		const storage = `${this.store}:backup-request`;
		if (localStorage.getItem(storage) || (await this.reserveQueuedRequest(storage))) return;
		await this.machine.requestMissingSecretsIfNeeded();
		await this.reserveQueuedRequest(storage);
	}

	private async save(key: BackupDecryptionKey, version: string): Promise<void> {
		const current = await this.version();
		if (current === version) return;
		this.audit = undefined;
		if (current) {
			await this.machine.disableBackup();
		} else if (!(await this.machine.getBackupKeys()).decryptionKey) {
			await this.reserveBackupRequest();
		}
		await this.machine.saveBackupDecryptionKey(key, version);
		this.local = undefined;
	}

	private async exportSeeds(): Promise<Seeds> {
		const exported = await this.machine.exportCrossSigningKeys();
		const master = exported?.masterKey;
		const selfSigning = exported?.self_signing_key;
		const userSigning = exported?.userSigningKey;
		if (!master || !selfSigning || !userSigning) throw new Error('Missing Matrix signing keys');
		return { master, selfSigning, userSigning };
	}

	async setup(): Promise<string> {
		const pending = await recoveryJournal(this.store);
		if (pending?.phase === 'setup' && !(await this.reconcileSetup(pending))) {
			await recoveryJournal(this.store, null, pending);
		}
		if (await this.hasBackup()) throw new Error('Matrix backup already configured');
		const seeds = await this.exportSeeds();
		const { key, backup, accountData, recoveryKey } = await this.create(seeds);
		await this.checkBackup(backup, key);
		const body = { accountData, backup };
		const binding = await journalKey(seeds.master, this.machine.identityKeys.ed25519.toBase64());
		// A crash can strand the first backup. Retain the encrypted backup key, never the setup code.
		const journal: Setup = { phase: 'setup', body, wrapped: await wrapJournal(binding, body, key.toBase64()) };
		await recoveryJournal(this.store, journal);
		try {
			await this.request('setupRecovery', body);
		} catch (error) {
			if (!(await this.reconcileSetup(journal))) throw error;
		}
		if (!(await this.hasBackup())) {
			await this.save(key, backup.version);
			await recoveryJournal(this.store, null, journal);
		}
		await this.upload(this.machine, await this.requireLocal(), 'setup');
		// Once setup commits, an offline upload failure must never hide the only copy of the recovery code.
		await this.offlineDelivery(true);
		return recoveryKey;
	}

	private async reconcileSetup(journal: Setup): Promise<boolean> {
		const { backup, accountData } = await this.request('getRecovery', {});
		// An empty read can race a committed setup. Only an explicit new setup may discard the journal.
		if (!backup && !accountData) return false;
		const local = await this.version();
		if (local && local !== journal.body.backup.version) throw new Error('Matrix backup already configured');
		const { master } = await this.exportSeeds();
		const binding = await journalKey(master, this.machine.identityKeys.ed25519.toBase64());
		const key = BackupDecryptionKey.fromBase64(await unwrapJournal(binding, journal));
		const version = await this.checkBackup(backup, key);
		if (canonical({ backup, accountData }) !== canonical(journal.body)) throw new Error('Unexpected Matrix setup data');
		await this.save(key, version);
		await recoveryJournal(this.store, null, journal);
		return true;
	}

	private async create(seeds: Seeds) {
		const key = BackupDecryptionKey.createRandomKey();
		const { algorithm, publicKeyBase64: public_key } = key.megolmV1PublicKey;
		if (algorithm !== 'm.megolm_backup.v1.curve25519-aes-sha2') throw new Error('Unsupported Matrix backup algorithm');
		const version = crypto.randomUUID().replaceAll('-', '');
		const signatures = await this.machine.sign(JSON.stringify({ public_key }));
		const backup: Backup = { version, algorithm, auth_data: { public_key, signatures: JSON.parse(signatures.asJSON()) } };
		const { hydration } = await stored(key, version);
		const { accountData, recoveryKey } = await seal({ ...seeds, backup: key.toBase64(), hydration });
		return { key, backup, accountData, recoveryKey };
	}

	// A lost setup response must not strand the signer until a background retry runs.
	async lifecycle(
		resumeSetupFor?: string,
	): Promise<{ rotation?: Rotation['phase']; rotationVersion?: string; total: number; backedUp: number }> {
		const journal = await recoveryJournal(this.store);
		if (journal?.phase === 'setup' && journal.body.backup.version === resumeSetupFor) await this.reconcileSetup(journal);
		const { total, backedUp }: RoomKeyCounts = await this.machine.roomKeyCounts();
		return {
			total,
			backedUp,
			...(journal && journal.phase !== 'setup' && { rotation: journal.phase, rotationVersion: journal.body.backup.version }),
		};
	}

	private async requireLocal(): Promise<Stored> {
		const local = await this.load();
		if (!local) throw new Error('No Matrix backup key');
		return local;
	}

	async offlineDelivery(refresh = false): Promise<'ready' | 'unavailable'> {
		const local = await this.requireLocal();
		if (refresh) {
			try {
				await this.offline.provision(local);
			} catch {
				return 'unavailable';
			}
		}
		return this.offline.ready(local.version) ? 'ready' : 'unavailable';
	}

	private async openRotation(journal: Rotation, accountData = journal.body.accountData) {
		const seeds = await this.exportSeeds();
		const binding = await journalKey(seeds.master, this.machine.identityKeys.ed25519.toBase64());
		const recoveryKey = await unwrapJournal(binding, journal);
		const opened = await unseal(accountData, recoveryKey);
		if (
			!opened.backup ||
			opened.master !== seeds.master ||
			opened.selfSigning !== seeds.selfSigning ||
			opened.userSigning !== seeds.userSigning
		) {
			throw new Error('Matrix signing identity changed');
		}
		const key = BackupDecryptionKey.fromBase64(opened.backup);
		const version = await this.checkBackup(journal.body.backup, key);
		return { recoveryKey, replacement: await stored(key, version, opened.hydration) };
	}

	private async source(journal?: Rotation) {
		this.audit = undefined;
		const local = await this.requireLocal();
		await this.checkBackup(await this.liveBackup(), local.key);
		const { cursor } = await this.offline.drain(local);
		await this.upload(this.machine, local, 'live');
		const snapshot = await this.snapshot(local.version);
		if (journal && (journal.body.previousVersion !== snapshot.version || journal.body.previousEtag !== snapshot.etag)) {
			throw new Error('Stale Matrix rotation; cancel and prepare again');
		}
		const inventory: Inventory = new Map();
		const { exported } = await this.readLive(local, 'rotation', { inventory, snapshot });
		const keys: Exported[] = JSON.parse(exported);
		if (keys.length !== inventory.size) throw new Error('Incomplete Matrix backup');
		const later: Exported[] = [];
		for (const item of keys) {
			const { room_id, session_id } = item;
			const source = inventory.get(pair(room_id, session_id));
			if (!source || !sameKey((source.earlier ?? source.winner).key, item)) throw new Error('Matrix backup does not match local history');
			if (source.earlier) later.push({ ...source.winner.key, room_id, session_id });
		}
		return { inventory, snapshot, exported, later, cursor };
	}

	// Rust keeps one ratchet per session, so re-encrypt distinct starting points in separate disposable machines.
	private async stage(
		{ body }: Rotation,
		replacement: Stored,
		exported: string,
		later: Exported[],
		inventory: Inventory,
	): Promise<Receipt | undefined> {
		const { version } = await this.request('beginRotation', body);
		if (version !== replacement.version) throw new Error('Unexpected Matrix staging version');
		const stageKeys = async (keys: string, count: number) => {
			const staged = await OlmMachine.initialize(this.machine.userId, this.machine.deviceId);
			try {
				const result: RoomKeyImportResult = await staged.importExportedRoomKeys(keys, () => undefined);
				if (result.importedCount !== count) throw new Error('Incomplete Matrix staging import');
				return await this.upload(staged, replacement, 'stage', inventory);
			} finally {
				staged.close();
			}
		};
		const receipt = await stageKeys(exported, inventory.size);
		return later.length ? stageKeys(JSON.stringify(later), later.length) : receipt;
	}

	async rotate(expectedVersion?: string): Promise<{ recoveryKey: string; version: string }> {
		let journal = expectedVersion === undefined ? await recoveryJournal(this.store) : await this.rotation(expectedVersion);
		if (journal?.phase === 'setup') throw new Error('Matrix setup incomplete');
		if (journal?.phase === 'committing') throw new Error('Matrix rotation already confirmed');
		const { inventory, snapshot, exported, later } = await this.source(journal);
		if (!journal) {
			const seeds = await this.exportSeeds();
			const { backup, accountData, recoveryKey } = await this.create(seeds);
			const binding = await journalKey(seeds.master, this.machine.identityKeys.ed25519.toBase64());
			const body = { previousVersion: snapshot.version, previousEtag: snapshot.etag, backup, accountData };
			journal = { phase: 'preparing', body, wrapped: await wrapJournal(binding, body, recoveryKey) };
			await recoveryJournal(this.store, journal);
		}
		const { recoveryKey, replacement } = await this.openRotation(journal);
		const expected = journal.phase === 'preparing' ? await this.stage(journal, replacement, exported, later, inventory) : journal.receipt;
		const verified = await this.readStage(replacement, inventory, expected);
		await this.snapshot(snapshot.version, snapshot);
		if (journal.phase === 'preparing') {
			await recoveryJournal(this.store, { ...journal, phase: 'ready', receipt: verified }, journal);
		}
		return { recoveryKey, version: replacement.version };
	}

	private async rotation(version: string): Promise<Rotation> {
		const journal = await recoveryJournal(this.store);
		if (!journal || journal.phase === 'setup' || journal.body.backup.version !== version) throw new MatrixRotationChangedError();
		return journal;
	}

	async commitRotation(version: string): Promise<void> {
		const journal = await this.rotation(version);
		if (journal.phase === 'preparing') throw new Error('Matrix rotation is not ready');
		if (journal.phase === 'ready') {
			const confirmed = { ...journal, phase: 'committing' as const };
			await recoveryJournal(this.store, confirmed, journal);
			return this.finish(confirmed);
		}
		await this.finish(journal);
	}

	private async finish(journal: Rotation): Promise<void> {
		if (journal.phase !== 'committing') throw new Error('Matrix rotation not confirmed');
		const { version } = journal.body.backup;
		let live = await this.request('getRecovery', {});
		if (live.backup?.version !== version) {
			const { inventory, snapshot, cursor } = await this.source(journal);
			const { replacement } = await this.openRotation(journal);
			await this.readStage(replacement, inventory, journal.receipt);
			await this.snapshot(snapshot.version, snapshot);
			// A stage prepared by a pre-upgrade browser has no offline recipient until activation.
			const dehydrated_device = journal.body.accountData['org.matrix.msc3814']
				? await this.offline.replacement(snapshot.version, replacement, cursor)
				: undefined;
			const result = await this.request('commitRotation', { version, ...journal.receipt, ...(dehydrated_device && { dehydrated_device }) });
			if (result.version !== version) throw new Error('Unexpected Matrix activation version');
			live = await this.request('getRecovery', {});
		}
		if (!live.accountData || live.backup?.version !== version) throw new Error('Stale Matrix activation');
		const { replacement } = await this.openRotation(journal, live.accountData);
		await this.checkBackup(live.backup, replacement.key);
		await this.save(replacement.key, version);
		await this.uploadAndVerify(await this.requireLocal());
		await this.offline.provision(replacement);
		await recoveryJournal(this.store, null, journal);
	}

	async cancelRotation(version: string): Promise<void> {
		const journal = await this.rotation(version);
		await this.request('cancelRotation', { version });
		if (journal.phase === 'committing' && (await this.liveBackup())?.version === version) {
			return this.finish(journal);
		}
		await recoveryJournal(this.store, null, journal);
	}

	private async loadIdentity(keys: Json, machine: OlmMachine): Promise<void> {
		const request = machine.queryKeysForUsers([machine.userId]);
		await machine.markRequestAsSent(request.id, request.type, JSON.stringify(keys));
	}

	private async refresh(keys: Directory, machine: OlmMachine, replacingIdentity: boolean): Promise<void> {
		const master = publicKey(keys.master_keys[this.user]);
		if (!master) throw new Error('Matrix signing identity changed');
		if (!replacingIdentity) {
			const previous = await this.machine.getIdentity(this.machine.userId);
			try {
				const pin = localStorage.getItem(`${this.store}:trust:${this.user}`);
				const pinned = pin && JSON.parse(pin).master;
				if ((pinned && pinned !== master) || (previous && publicKey(JSON.parse(previous.masterKey)) !== master)) {
					throw new Error('Matrix signing identity changed');
				}
			} finally {
				// Identity handles keep the device database open even after the machine closes.
				previous?.free();
			}
		}
		await this.loadIdentity(keys, machine);
		const identity = await machine.getIdentity(machine.userId);
		try {
			if (
				!(identity instanceof OwnUserIdentity) ||
				identity.hasVerificationViolation() ||
				publicKey(JSON.parse(identity.masterKey)) !== master ||
				publicKey(JSON.parse(identity.selfSigningKey)) !== publicKey(keys.self_signing_keys[this.user]) ||
				publicKey(JSON.parse(identity.userSigningKey)) !== publicKey(keys.user_signing_keys[this.user])
			) {
				throw new Error('Unaccepted Matrix signing identity');
			}
		} finally {
			identity?.free();
		}
	}

	private async checkBackup(backup: Backup | undefined, key: BackupDecryptionKey, machine = this.machine): Promise<string> {
		const { algorithm, publicKeyBase64 } = key.megolmV1PublicKey;
		if (
			!backup ||
			!/^[0-9a-f]{32}$/.test(backup.version) ||
			backup.algorithm !== algorithm ||
			backup.auth_data.public_key !== publicKeyBase64
		) {
			throw new Error('Matrix backup key or version mismatch');
		}
		const known = await this.load();
		if (known) {
			const sameKey = known.key.megolmV1PublicKey.publicKeyBase64 === publicKeyBase64;
			if (sameKey !== (known.version === backup.version)) throw new Error('Matrix backup key or version mismatch');
		}
		const { userState }: SignatureVerification = await machine.verifyBackup(backup);
		if (userState !== SignatureState.ValidAndTrusted && userState !== SignatureState.ValidButNotTrusted) {
			throw new Error('Invalid Matrix backup signature');
		}
		return backup.version;
	}

	private async adopt(key: BackupDecryptionKey, version: string): Promise<void> {
		await this.save(key, version);
		const journal = await recoveryJournal(this.store);
		if (journal && (journal.phase === 'setup' || (journal.body.previousVersion !== version && journal.body.backup.version !== version))) {
			await recoveryJournal(this.store, null, journal);
		}
	}

	async acceptBackup(secret: string): Promise<void> {
		const key = BackupDecryptionKey.fromBase64(secret);
		const version = await this.checkBackup(await this.liveBackup(), key);
		await this.adopt(key, version);
	}

	private async openVault(key: string, keys: Json, machine: OlmMachine, replacingIdentity = false) {
		const { accountData, backup } = await this.request('getRecovery', {});
		if (!accountData) throw new Error('Missing Matrix recovery data');
		const seeds = await unseal(accountData, key);
		await verifySeeds(seeds, this.user, keys);
		await this.refresh(keys as Directory, machine, replacingIdentity);
		if (!seeds.backup) throw new Error('Missing Matrix backup');
		const decryptionKey = BackupDecryptionKey.fromBase64(seeds.backup);
		const version = await this.checkBackup(backup, decryptionKey, machine);
		if (seeds.hydration) await stored(decryptionKey, version, seeds.hydration);
		return { seeds, decryptionKey, version, accountData, backup };
	}

	private async checkedTotal() {
		const { total, backedUp, rotation } = await this.lifecycle();
		if (rotation || backedUp !== total) throw new Error('Incomplete Matrix backup');
		return total;
	}

	// A check must not install signing keys, enable backup, approve a login or import history.
	async check(key: string, keys: Json): Promise<MatrixRecoveryProof | undefined> {
		const verifier = await OlmMachine.initialize(this.machine.userId, this.machine.deviceId);
		try {
			const { version, backup, accountData } = await this.openVault(key, keys, verifier);
			const local = await this.load();
			if (local?.version !== version) return;
			const total = await this.checkedTotal();
			const snapshot = await this.snapshot(version);
			await this.readLive(local, 'backup', { snapshot });
			await this.offline.check(local);
			return { ...snapshot, total, vault: await sha256(canonical({ backup, accountData })) };
		} finally {
			verifier.close();
		}
	}

	// The user may leave the confirmation open while another tab receives keys or another device rotates the vault.
	async confirm(proof: MatrixRecoveryProof): Promise<void> {
		const { accountData, backup } = await this.request('getRecovery', {});
		if (
			proof.version !== (await this.version()) ||
			proof.total !== (await this.checkedTotal()) ||
			proof.vault !== (await sha256(canonical({ backup, accountData })))
		) {
			throw new Error('Matrix backup changed');
		}
		await this.snapshot(proof.version, proof);
		await this.offline.check(await this.requireLocal());
	}

	private async beginRestore(version: string, approval = false) {
		const fingerprint = this.machine.identityKeys.ed25519.toBase64();
		if (!approval) {
			const pending = await restoreIntent(this.store);
			if (pending?.version === version && pending.fingerprint === fingerprint) return pending;
		}
		const intent = { version, fingerprint, approval };
		await restoreIntent(this.store, intent);
		return intent;
	}

	async recover(key: string, keys: Json, replacingIdentity = false, pending = false): Promise<void> {
		// A replacement must prove its entire chain and backup before it can displace the current Rust identity.
		const verifier = replacingIdentity ? await OlmMachine.initialize(this.machine.userId, this.machine.deviceId) : this.machine;
		try {
			const { seeds, decryptionKey, version } = await this.openVault(key, keys, verifier, replacingIdentity);
			if (replacingIdentity) await this.loadIdentity(keys, this.machine);
			const status = await this.machine.importCrossSigningKeys(seeds.master, seeds.selfSigning, seeds.userSigning);
			if (!status.hasMaster || !status.hasSelfSigning || !status.hasUserSigning) throw new Error('Matrix signing import failed');
			await this.adopt(decryptionKey, version);
			await this.beginRestore(version, pending);
		} finally {
			if (replacingIdentity) verifier.close();
		}
	}

	private proofId(room: string, session: string): string {
		return `${this.store}:restored:${JSON.stringify([room, session])}`;
	}

	verifiedSender(room: string, session: string, curve: string, ed: string): string | undefined {
		const proof = localStorage.getItem(this.proofId(room, session));
		if (!proof) return;
		const [sender, expectedCurve, expectedEd]: string[] = JSON.parse(proof);
		if (expectedCurve === curve && expectedEd === ed) return sender;
	}

	private async protect({ key, proofKey }: Stored, rooms: Rooms, inventory?: Inventory): Promise<void> {
		const own = this.machine.identityKeys;
		const ownCurve = own.curve25519.toBase64();
		const ownEd = own.ed25519.toBase64();
		await forSessions(rooms, async (room, session, entry) => {
			const data = decrypt(key, entry.session_data);
			let sender: string | null | undefined;
			if (inventory) {
				const copies = inventory.get(pair(room, session));
				const source = copies?.earlier?.index === entry.first_message_index ? copies.earlier : copies?.winner;
				if (!source || source.index !== entry.first_message_index || !sameKey(source.key, data)) {
					throw new Error('Unexpected Matrix staging content');
				}
				// A temporary import does not know the original sender's trust or forwarding history.
				entry.is_verified = source.verified;
				entry.forwarded_count = source.forwards;
				sender = source.sender;
			} else {
				const {
					sender_key: curve,
					sender_claimed_keys: { ed25519: ed },
				} = data;
				sender =
					curve === ownCurve && ed === ownEd
						? this.user
						: (this.verifiedSender(room, session, curve, ed) ?? this.lookupSender?.(curve, ed));
			}
			const iv = crypto.getRandomValues(new Uint8Array(12));
			const additionalData = authenticatedData(this.user, room, session, entry);
			const encrypted = await crypto.subtle.encrypt(
				{ name: 'AES-GCM', iv, additionalData },
				proofKey,
				encoder.encode(JSON.stringify(sender ?? null)),
			);
			entry.session_data.proof = { iv: encode(iv), ciphertext: encode(encrypted) };
		});
	}

	async backup(canResumeSetup?: (version: string) => Promise<boolean>): Promise<void> {
		const previous = this.audit;
		this.audit = undefined;
		const journal = await recoveryJournal(this.store);
		if (journal?.phase === 'setup') {
			if (canResumeSetup && !(await canResumeSetup(journal.body.backup.version))) return;
			await this.reconcileSetup(journal);
		}
		if (journal?.phase === 'committing') return this.finish(journal);
		if (journal?.phase === 'preparing') {
			await this.rotate(journal.body.backup.version);
			return;
		}
		const local = await this.load();
		if (!local) return;
		await this.checkBackup(await this.liveBackup(), local.key);
		await this.uploadAndVerify(local, journal ? undefined : previous);
		if (!journal) await this.offline.resume(local);
	}

	// Reusing the same Megolm session must not download the entire vault for each message.
	private async uploadAndVerify(local: Stored, previous?: Snapshot & { total: number }): Promise<void> {
		const wrote = await this.upload(this.machine, local, 'live');
		const snapshot = await this.snapshot(local.version);
		const { total, backedUp }: RoomKeyCounts = await this.machine.roomKeyCounts();
		if (
			!wrote &&
			previous &&
			total === backedUp &&
			previous.total === total &&
			previous.version === snapshot.version &&
			previous.etag === snapshot.etag &&
			previous.count === snapshot.count &&
			previous.digest === snapshot.digest
		) {
			this.audit = previous;
			return;
		}
		await this.readLive(local, 'backup', { snapshot });
		if (total === backedUp) this.audit = { ...snapshot, total };
	}

	private async upload(
		machine: OlmMachine,
		local: Stored,
		mode: 'setup' | 'live' | 'stage',
		inventory?: Inventory,
	): Promise<Receipt | undefined> {
		if (!(await machine.isBackupEnabled())) {
			await machine.enableBackupV1(local.key.megolmV1PublicKey.publicKeyBase64, local.version);
		}
		let last: Receipt | undefined;
		for (;;) {
			const item = await machine.backupRoomKeys();
			if (!item) return last;
			if (item.version !== local.version) throw new Error('Unexpected Matrix backup version');
			const { rooms }: { rooms: Rooms } = JSON.parse(item.body);
			await this.protect(local, rooms, inventory);
			let response: Receipt;
			try {
				response = await this.request(mode === 'stage' ? 'stageKeys' : 'backupKeys', { version: item.version, rooms });
			} catch (error) {
				// Setup has already activated the first key. Return it even if uploads need a retry.
				if (mode === 'setup') return;
				throw error;
			}
			last = receipt(response);
			await machine.markRequestAsSent(item.id, item.type, JSON.stringify(response));
		}
	}

	private async authenticate({ key, proofKey }: Stored, room: string, session: string, entry: Session) {
		const { iv, ciphertext } = entry.session_data.proof;
		const additionalData = authenticatedData(this.user, room, session, entry);
		const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(iv), additionalData }, proofKey, decode(ciphertext));
		const sender: string | null = JSON.parse(decoder.decode(plaintext));
		return {
			key: decrypt(key, entry.session_data),
			index: entry.first_message_index,
			sender,
			verified: entry.is_verified,
			forwards: entry.forwarded_count,
		};
	}

	private async forCopies(local: Stored, { rooms, earlier }: Page, visit: (room: string, session: string, copies: Copies) => void) {
		if (earlier) {
			for (const [room, batch] of Object.entries(earlier)) {
				for (const id of Object.keys(batch.sessions)) {
					if (!rooms[room]?.sessions[id]) throw new Error('Unexpected Matrix backup session');
				}
			}
		}
		await forSessions(rooms, async (room, session, entry) => {
			const winner = await this.authenticate(local, room, session, entry);
			const extra = earlier?.[room]?.sessions[session];
			if (!extra) return visit(room, session, { winner });
			const history = await this.authenticate(local, room, session, extra);
			if (
				!winner.verified ||
				history.verified ||
				history.index >= winner.index ||
				!sameOrigin(winner.key, history.key) ||
				(winner.sender && history.sender && winner.sender !== history.sender)
			) {
				throw new Error('Inconsistent Matrix backup history');
			}
			visit(room, session, { winner, earlier: history });
		});
	}

	private async importPage(local: Stored, page: Page, scan?: Scan): Promise<number> {
		const batches = new Map<string, Map<string, RoomKey>>();
		const proofs = new Map<string, string>();
		await this.forCopies(local, page, (room, session, copies) => {
			if (scan) {
				const id = pair(room, session);
				if (scan.ids.has(id)) throw new Error('Duplicate Matrix backup session');
				const proof = page.earlier?.[room]?.sessions[session]?.session_data.proof;
				scan.ids.set(id, proof ? [room, session, proof.iv, proof.ciphertext] : [room, session]);
				scan.inventory?.set(id, copies);
				if (!scan.restore) return;
			}
			// A sender binding names the same pair of identity keys, not a verification grade for the earlier ratchet.
			const sender = copies.earlier?.sender ?? copies.winner.sender;
			const data = (copies.earlier ?? copies.winner).key;
			let batch = batches.get(room);
			if (!batch) {
				batch = new Map();
				batches.set(room, batch);
			}
			batch.set(session, data);
			if (sender) proofs.set(this.proofId(room, session), JSON.stringify([sender, data.sender_key, data.sender_claimed_keys.ed25519]));
		});
		if (!batches.size) return 0;
		const keys = new Map<RoomId, Map<string, RoomKey>>();
		for (const [room, batch] of batches) keys.set(new RoomId(room), batch);
		let failures: bigint | undefined;
		const result = await this.machine.importBackedUpRoomKeys(
			keys,
			(_progress, _total, failed) => {
				failures = failed;
			},
			local.version,
		);
		try {
			// A repeated restore can import zero new keys, but a nonempty page must contain valid sessions.
			if (failures || !result.totalCount) throw new Error('Invalid Matrix backup sessions');
			for (const [id, proof] of proofs) localStorage.setItem(id, proof);
			return result.importedCount;
		} finally {
			result.free();
		}
	}

	private async snapshot(version: string, expected?: Snapshot): Promise<Snapshot> {
		const response = await this.request('backupStatus', { version });
		const { digest } = response;
		if (response.version !== version || typeof digest !== 'string' || (expected && expected.digest !== digest)) {
			throw new Error('Matrix backup snapshot changed');
		}
		return { version, digest, ...receipt(response, expected) };
	}

	private async *pages(op: 'restoreKeys' | 'readStage', version: string) {
		let after: string | undefined;
		const seen = new Set<string>();
		for (;;) {
			const page = await this.request(op, { version, ...(after && { after }) });
			yield page;
			const { next } = page;
			if (next === undefined) return;
			if (typeof next !== 'string' || !next || seen.has(next)) throw new Error('Invalid Matrix restore cursor');
			seen.add(next);
			after = next;
		}
	}

	private async readLive(local: Stored, mode: 'backup' | 'restore' | 'rotation', options?: { inventory?: Inventory; snapshot?: Snapshot }) {
		const snapshot = options?.snapshot ?? (await this.snapshot(local.version));
		const scan: Scan = { ids: new Map(), inventory: options?.inventory, restore: mode !== 'backup' };
		const { ids } = scan;
		let total = 0;
		for await (const page of this.pages('restoreKeys', local.version)) {
			const before = ids.size;
			total += await this.importPage(local, page, scan);
			if (ids.size > snapshot.count || (page.next !== undefined && before === ids.size)) throw new Error('Invalid Matrix backup page');
		}
		if (ids.size !== snapshot.count || (await digest([...ids.values()])) !== snapshot.digest) throw new Error('Incomplete Matrix backup');
		let covered = 0;
		let missing = false;
		const exported: string = await this.machine.exportRoomKeys((session: InboundGroupSession) => {
			if (ids.has(pair(session.roomId.toString(), session.sessionId))) covered++;
			else missing = true;
			return mode === 'rotation';
		});
		if ((mode !== 'restore' && missing) || (mode !== 'backup' && covered !== ids.size)) throw new Error('Incomplete Matrix backup');
		await this.snapshot(local.version, snapshot);
		if (mode === 'restore' && !missing) this.audit = { ...snapshot, total: covered };
		return { total, exported };
	}

	private async readStage(local: Stored, inventory: Inventory, expected?: Receipt): Promise<Receipt> {
		let verified = expected;
		const count = inventory.size;
		for await (const page of this.pages('readStage', local.version)) {
			verified = receipt(page, verified);
			if (verified.count !== count) throw new Error('Unexpected Matrix staging count');
			const before = inventory.size;
			await this.forCopies(local, page, (room, session, staged) => {
				const id = pair(room, session);
				const source = inventory.get(id);
				if (!source || !sameCopy(source.winner, staged.winner) || !sameCopy(source.earlier, staged.earlier)) {
					throw new Error('Unexpected Matrix staging content');
				}
				inventory.delete(id);
			});
			if (page.next !== undefined && inventory.size === before) throw new Error('Invalid Matrix staging page');
		}
		if (!verified || inventory.size) throw new Error('Incomplete Matrix staging backup');
		return verified;
	}

	async restore(): Promise<number> {
		this.audit = undefined;
		const local = await this.requireLocal();
		const intent = await this.beginRestore(local.version);
		await this.checkBackup(await this.liveBackup(), local.key);
		let drain;
		let total;
		try {
			drain = await this.offline.drain(local);
		} finally {
			// Even a partial offline delivery can replace a session with one that starts later. Restore the earliest backup last.
			({ total } = await this.readLive(local, 'restore'));
		}
		if (drain.received) await this.uploadAndVerify(local, this.audit);
		await this.offline.complete(local, drain);
		await restoreIntent(this.store, null, intent);
		return total + drain.imported;
	}

	async restoreSession(roomId: string, sessionId: string): Promise<'restored' | 'skipped' | 'absent'> {
		const local = await this.load();
		if (!local) return 'skipped';
		const backup = await this.liveBackup();
		if (backup?.version !== local.version) return 'skipped';
		await this.checkBackup(backup, local.key);
		const page = await this.request('restoreSession', { version: local.version, roomId, sessionId });
		if (!page.rooms || typeof page.rooms !== 'object' || Array.isArray(page.rooms)) throw new Error('Invalid Matrix backup sessions');
		const ids = Object.keys(page.rooms);
		if (!ids.length) {
			if (page.earlier !== undefined) throw new Error('Unexpected Matrix backup session');
			return 'absent';
		}
		const sessions = Object.keys(page.rooms[ids[0]].sessions);
		if (ids.length !== 1 || ids[0] !== roomId || sessions.length !== 1 || sessions[0] !== sessionId) {
			throw new Error('Unexpected Matrix backup session');
		}
		return (await this.importPage(local, page)) > 0 ? 'restored' : 'skipped';
	}
}
