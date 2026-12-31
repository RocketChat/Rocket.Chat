import type {
	AtLeast,
	EncryptedMessageContent,
	IE2EEMessage,
	IE2EEPinnedMessage,
	IMessage,
	IRoom,
	IUploadWithUser,
	IUser,
	IUserE2EKey,
	IUserE2EPublicKey,
} from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';

import {
	getRoomKeyType,
	getSupportedKeyTypes,
	getWrappingKeyType,
	isKeyTypeSupported,
	keyAlgorithms,
	type PrivateKeys,
} from './algoRouter';
import * as Rsa from './crypto/rsa';
import type { E2EDependencies, E2EStorage, E2EStorageKey, E2ESubscription } from './dependencies';
import { generatePassphrase } from './helper';
import { Keychain } from './keychain';
import { createSilentLogger, type E2ELogger } from './logger';
import { getE2EMentions } from './mentions';
import { E2ERoom } from './room';
import { isE2EEReady, type E2EEState } from './states';

/** Whether both stringified JWKs are of the same RSA pair. The private key alone tells its public one, by the modulus `n`. */
const isKeyPair = (privateKey: string, publicKey: string): boolean => {
	try {
		const { n } = JSON.parse(privateKey);
		return Boolean(n) && n === JSON.parse(publicKey).n;
	} catch {
		return false;
	}
};

export type OwnKey = { type: string; publicKey: string | undefined };

type KeyPair = {
	public_key: string | null;
	private_key: string | null;
};

/** Where a message comes from: the room, the last message of a subscription, or a background read of the room history. */
export type DecryptSource = 'message' | 'lastMessage' | 'history';

/** Runs when a decryption starts. The function it returns gets the result, unless the session ended meanwhile. */
export type DecryptObserver = (source: DecryptSource) => (decrypted: IMessage, encrypted: IMessage) => void;

type E2ESessionEvents = Record<E2EEState, void> & {
	E2E_STATE_CHANGED: { prevState: E2EEState; nextState: E2EEState };
	/** The keys of the room are loaded: content that failed to decrypt before can be tried again. */
	E2E_ROOM_READY: IRoom['_id'];
	MESSAGE_DELETED: IMessage;
};

const ROOM_KEY_EXCHANGE_SIZE = 10;

// The guard of `core-typings` would bring the whole package to the clients that load this one.
const isPinnedMessage = (message: IMessage): message is IE2EEPinnedMessage => message.t === 'message_pinned_e2e';

const hasEncryptedContent = (file: IUploadWithUser): file is IUploadWithUser & EncryptedMessageContent =>
	typeof file.content?.ciphertext === 'string' &&
	(file.content.algorithm === 'rc.v1.aes-sha2' ||
		(file.content.algorithm === 'rc.v2.aes-sha2' && typeof file.content.iv === 'string' && typeof file.content.kid === 'string'));

const sampleRooms = (roomIds: string[]): string[] => {
	const pool = [...roomIds];
	const size = Math.min(ROOM_KEY_EXCHANGE_SIZE, pool.length);
	for (let i = 0; i < size; i++) {
		const j = i + Math.floor(Math.random() * (pool.length - i));
		[pool[i], pool[j]] = [pool[j], pool[i]];
	}
	return pool.slice(0, size);
};

/** Holds the user's keys and the encrypted rooms of one login. */
export class E2ESession extends Emitter<E2ESessionEvents> {
	private userId: string | false = false;

	private keychain!: Keychain;

	private instancesByRoomId: Record<IRoom['_id'], E2ERoom> = {};

	private db_public_key: string | null | undefined;

	private db_private_key: string | null | undefined;

	private db_keys: IUserE2EKey[] | undefined;

	public privateKey: Rsa.PrivateKey | undefined = undefined;

	public publicKey: string | undefined = undefined;

	private userKeys: IUserE2EKey[] = [];

	private keyDistributionInterval: ReturnType<typeof setInterval> | null = null;

	/** Moves on each start and stop of the client, so a key load of an ended session writes no key to memory or storage. */
	private startGeneration = 0;

	private state: E2EEState = 'NOT_STARTED';

	private decryptObservers = new Set<DecryptObserver>();

	private readonly log: E2ELogger;

	readonly roomLog: E2ELogger;

	constructor(readonly dependencies: E2EDependencies) {
		super();

		const { createLogger = createSilentLogger } = dependencies;
		this.log = createLogger('E2E');
		this.roomLog = createLogger('E2E:Room');

		this.on('READY', async () => {
			await this.onE2EEReady();
		});

		this.on('SAVE_PASSWORD', async () => {
			await this.onE2EEReady();
		});

		this.on('DISABLED', () => {
			this.unsubscribeFromSubscriptions?.();
		});

		this.on('NOT_STARTED', () => {
			this.unsubscribeFromSubscriptions?.();
		});

		this.on('ERROR', () => {
			this.unsubscribeFromSubscriptions?.();
		});
	}

	getState() {
		return this.state;
	}

	isEnabled(): boolean {
		return this.state !== 'DISABLED';
	}

	isReady(): boolean {
		return isE2EEReady(this.state);
	}

	private get roomKeyTypes(): string[] {
		return this.dependencies.isPostQuantumEnabled?.() ? getSupportedKeyTypes() : [Rsa.KEY_TYPE];
	}

	get roomKeyType(): string {
		return this.roomKeyTypes[0];
	}

	get privateKeys(): PrivateKeys {
		return { rsa: this.privateKey, keys: this.userKeys };
	}

	/** The keys that a new room key can be for, the newest first. */
	getOwnKeys(): OwnKey[] {
		return this.roomKeyTypes
			.map((type) => ({ type, publicKey: this.getPublicKey(type) }))
			.filter(({ type, publicKey }) => publicKey || type === Rsa.KEY_TYPE);
	}

	getPublicKey(type: string): string | undefined {
		if (type === Rsa.KEY_TYPE) {
			return this.publicKey;
		}
		return this.userKeys.find((key) => key.type === type)?.public_key;
	}

	isUserKeyMissing(type: string): boolean {
		return type !== Rsa.KEY_TYPE && (!isKeyTypeSupported(type) || !this.getPublicKey(type));
	}

	async onE2EEReady() {
		const span = this.log.span('onE2EEReady');
		const generation = this.startGeneration;

		this.initiateHandshake();

		for (const step of [
			() => this.handleAsyncE2EESuggestedKey(),
			() => this.decryptSubscriptions(),
			() => this.initiateKeyDistribution(),
		]) {
			try {
				await step();
			} catch (error) {
				// A failed request must not leave the session without following its subscriptions.
				span.set('error', error).error('Error while getting ready');
			}

			if (this.isStale(generation)) {
				return;
			}
		}

		this.observeSubscriptions();
	}

	async onSubscriptionChanged(sub: E2ESubscription): Promise<void> {
		const span = this.log
			.span('onSubscriptionChanged')
			.set('subscription_id', sub._id)
			.set('room_id', sub.rid)
			.set('encrypted', sub.encrypted);
		if (!sub.encrypted && !sub.E2EKey) {
			this.removeInstanceByRoomId(sub.rid);
			return;
		}

		const e2eRoom = await this.getInstanceByRoomId(sub.rid);
		if (!e2eRoom) {
			span.warn('no e2eRoom found');
			return;
		}

		// A suggestion is for a member without the room key.
		if (sub.E2ESuggestedKey && !sub.E2EKey) {
			if (await e2eRoom.importSuggestedKey(sub.E2ESuggestedKey)) {
				await this.acceptSuggestedKey(sub.rid);
				e2eRoom.keyReceived();
			} else if (!this.isUserKeyMissing(getWrappingKeyType(sub.E2ESuggestedKey))) {
				span.warn('rejected');
				await this.rejectSuggestedKey(sub.rid);
			}
		}

		if (sub.encrypted) {
			e2eRoom.resume();
		} else {
			e2eRoom.pause();
		}

		// Cover private groups and direct messages
		if (!e2eRoom.isSupportedRoomType(sub.t)) {
			e2eRoom.disable();
			return;
		}

		if (sub.E2EKey && e2eRoom.isWaitingKeys() && e2eRoom.isCurrentRoomKey(sub.E2EKey) && (await e2eRoom.importGroupKey(sub.E2EKey))) {
			e2eRoom.keyReceived();
			return;
		}

		if (!e2eRoom.isReady()) {
			return;
		}

		if (sub.lastMessage?.e2e !== 'done') {
			await e2eRoom.decryptSubscription();
		}
	}

	private unsubscribeFromSubscriptions: (() => void) | undefined;

	observeSubscriptions() {
		const span = this.log.span('observeSubscriptions');
		this.unsubscribeFromSubscriptions?.();

		const { records } = this.dependencies;
		const syncSubscriptions = () => {
			const subscriptions = records.filterSubscriptions((sub) => Boolean(sub.encrypted || sub.E2EKey));

			const subscribed = new Set(subscriptions.map((sub) => sub.rid));
			const excess = Object.keys(this.instancesByRoomId).filter((rid) => !subscribed.has(rid));

			if (excess.length) {
				span.info('Unsubscribing from excess instances');
				excess.forEach((rid) => this.removeInstanceByRoomId(rid));
			}

			for (const sub of subscriptions) {
				this.onSubscriptionChanged(sub).catch((error) => span.set('error', error).error('Error handling a subscription change'));
			}
		};

		this.unsubscribeFromSubscriptions = records.onSubscriptionsChange(syncSubscriptions);
		syncSubscriptions();
	}

	setState(nextState: E2EEState) {
		const span = this.log.span('setState').set('prevState', this.state).set('nextState', nextState);
		const prevState = this.state;

		this.state = nextState;

		span.info(`${prevState} -> ${nextState}`);
		this.emit('E2E_STATE_CHANGED', { prevState, nextState });

		this.emit(nextState);
	}

	async handleAsyncE2EESuggestedKey() {
		const span = this.log.span('handleAsyncE2EESuggestedKey');
		const subs = this.dependencies.records.filterSubscriptions((sub) => typeof sub.E2ESuggestedKey !== 'undefined');
		await this.handleSubscriptions(
			subs.filter((sub) => sub.E2ESuggestedKey && !sub.E2EKey),
			async (sub) => {
				const e2eRoom = await this.getInstanceByRoomId(sub.rid);
				span.set('subscription_id', sub._id).set('room_id', sub.rid);

				if (!e2eRoom) {
					return;
				}

				if (sub.E2ESuggestedKey && (await e2eRoom.importSuggestedKey(sub.E2ESuggestedKey))) {
					span.info('importedE2ESuggestedKey');
					await this.acceptSuggestedKey(sub.rid);
					e2eRoom.keyReceived();
				} else if (sub.E2ESuggestedKey && !this.isUserKeyMissing(getWrappingKeyType(sub.E2ESuggestedKey))) {
					span.error('invalidE2ESuggestedKey');
					await this.rejectSuggestedKey(sub.rid);
				}

				if (sub.encrypted) {
					e2eRoom.resume();
				} else {
					e2eRoom.pause();
				}
			},
		);
		span.info('handledAsyncE2ESuggestedKey');
	}

	private readonly pendingRooms = new Map<IRoom['_id'], Promise<IRoom | null>>();

	/** Resolves to `null` when the session ends before the client has the room. Callers share the wait for a room. */
	private waitForRoom(rid: IRoom['_id']): Promise<IRoom | null> {
		const { records } = this.dependencies;
		const room = records.getRoom(rid);
		if (room) {
			return Promise.resolve(room);
		}

		const pending = this.pendingRooms.get(rid);
		if (pending) {
			return pending;
		}

		const waiting = new Promise<IRoom | null>((resolve) => {
			const settle = (room: IRoom | null) => {
				stopFollowing.forEach((stop) => stop());
				this.pendingRooms.delete(rid);
				resolve(room);
			};
			const stopFollowing = [
				records.onRoomsChange(() => {
					const room = records.getRoom(rid);
					if (room) {
						settle(room);
					}
				}),
				this.on('DISABLED', () => settle(null)),
			];
		});
		this.pendingRooms.set(rid, waiting);
		return waiting;
	}

	/** Runs `handle` for each subscription. The ones whose room the client does not have yet are not waited for. */
	private async handleSubscriptions(subscriptions: E2ESubscription[], handle: (subscription: E2ESubscription) => Promise<void>) {
		await Promise.all(
			subscriptions.map(async (subscription) => {
				if (this.dependencies.records.getRoom(subscription.rid)) {
					return handle(subscription);
				}
				handle(subscription).catch((error) => this.log.span('handleSubscriptions').error('Error handling a subscription', error));
			}),
		);
	}

	async getInstanceByRoomId(rid: IRoom['_id']): Promise<E2ERoom | null> {
		if (!this.userId) {
			return null;
		}

		const generation = this.startGeneration;
		const room = await this.waitForRoom(rid);

		if (!room || this.isStale(generation)) {
			return null;
		}

		if (room.t !== 'd' && room.t !== 'p') {
			return null;
		}

		if (!room.encrypted) {
			return null;
		}

		if (!this.instancesByRoomId[rid] && this.userId) {
			const e2eRoom = new E2ERoom(this.userId, room, this);
			// A message sent with an old room key decrypts only after the old keys are loaded, so the retry waits for them.
			const emitRoomReady = () => this.emit('E2E_ROOM_READY', rid);
			e2eRoom.on('READY', () => {
				void e2eRoom.whenOldRoomKeysLoaded().then(emitRoomReady, emitRoomReady);
			});
			this.instancesByRoomId[rid] = e2eRoom;
		}

		// When the key was already set and is changed via an update, we update the room instance
		if (
			this.instancesByRoomId[rid].keyID !== undefined &&
			room.e2eKeyId !== undefined &&
			this.instancesByRoomId[rid].keyID !== room.e2eKeyId
		) {
			// KeyID was changed, update instance with new keyID and put room in waiting keys status
			this.instancesByRoomId[rid].onRoomKeyReset(room.e2eKeyId);
		}

		return this.instancesByRoomId[rid] ?? null;
	}

	/**
	 * The room of content that is about to be sent, or `null` to send it without encryption: there is no session, or the room is
	 * not encrypted. Rejects when the session ended meanwhile, because it is then unknown whether the room is encrypted.
	 */
	async getInstanceToSend(rid: IRoom['_id']): Promise<E2ERoom | null> {
		const { userId, startGeneration } = this;
		const e2eRoom = await this.getInstanceByRoomId(rid);
		if (!e2eRoom && userId && this.isStale(startGeneration)) {
			throw new Error('The end-to-end encryption session ended');
		}
		return e2eRoom;
	}

	async canDecrypt(rid: IRoom['_id']): Promise<boolean> {
		return (await this.getInstanceByRoomId(rid))?.shouldConvertReceivedMessages() ?? false;
	}

	/** The message as it reads once decrypted, or as it came when there is no key to decrypt it with. */
	async decryptReceivedMessage(message: IMessage): Promise<IMessage> {
		if (!(await this.canDecrypt(message.rid))) {
			return message;
		}

		return isPinnedMessage(message) ? this.decryptPinnedMessage(message) : this.decryptMessage(message);
	}

	/**
	 * Leaves the message as it came when its room is not encrypted, has no key yet, or the message is a command. Rejects when
	 * it cannot tell whether the room is encrypted. With `mentionPattern`, the mentions go readable for the server to notify.
	 */
	async encryptMessageToSend<T extends AtLeast<IMessage, '_id' | 'rid' | 'msg'>>(
		message: T,
		{ mentionPattern }: { mentionPattern?: string } = {},
	): Promise<T | IE2EEMessage> {
		const e2eRoom = await this.getInstanceToSend(message.rid);
		if (!e2eRoom) {
			return message;
		}

		const room = this.dependencies.records.getRoom(message.rid);
		if (!room) {
			throw new Error('The room of the message is gone');
		}

		if (room.encrypted) {
			e2eRoom.resume();
		} else {
			e2eRoom.pause();
		}

		if (!(await e2eRoom.shouldConvertSentMessages(message))) {
			return message;
		}

		if (mentionPattern !== undefined) {
			message.e2eMentions = getE2EMentions(message.msg, mentionPattern);
		}

		return e2eRoom.encryptMessage(message);
	}

	removeInstanceByRoomId(rid: IRoom['_id']): void {
		delete this.instancesByRoomId[rid];
	}

	private async persistKeys(
		{ public_key, private_key }: KeyPair,
		password: string,
		generation: number,
		{ force }: { force: boolean } = { force: false },
	): Promise<void> {
		if (typeof public_key !== 'string' || typeof private_key !== 'string') {
			throw new Error('Failed to persist keys as they are not strings.');
		}

		const encodedPrivateKey = await this.keychain.encryptKey(private_key, password);

		if (!encodedPrivateKey) {
			throw new Error('Failed to encode private key with provided password.');
		}

		const userKeys = await Promise.all(this.userKeys.map((key) => this.encryptUserKey(key, password)));

		// The request goes out as the account now logged in, which must not get the keys of the previous one.
		if (this.isStale(generation)) {
			throw new Error('The session ended before the keys were sent');
		}

		const rsaKey = { public_key, private_key: JSON.stringify(encodedPrivateKey) };
		await this.dependencies.rest.post('/v1/e2e.setUserPublicAndPrivateKeys', {
			// Only a server that has more than one type of key accepts `keys`.
			...(userKeys.length ? { keys: [{ type: Rsa.KEY_TYPE, ...rsaKey }, ...userKeys] } : rsaKey),
			force,
		});
	}

	private async encryptUserKey(key: IUserE2EKey, password: string): Promise<IUserE2EKey> {
		return { ...key, private_key: JSON.stringify(await this.keychain.encryptKey(key.private_key, password)) };
	}

	private async createUserKey(type: string, password: string, generation: number): Promise<IUserE2EKey | undefined> {
		const userKey = await keyAlgorithms.get(type)?.generateUserKey?.();
		if (!userKey) {
			return;
		}

		const encryptedKey = await this.encryptUserKey({ type, ...userKey }, password);
		if (this.isStale(generation)) {
			return;
		}

		const { key } = await this.dependencies.rest.post('/v1/e2e.addUserKey', encryptedKey);

		return key;
	}

	private needsKeyType(type: string): boolean {
		const { records } = this.dependencies;
		return (
			type === this.roomKeyType ||
			records
				.filterSubscriptions(({ encrypted }) => Boolean(encrypted))
				.some(({ rid }) => getRoomKeyType(records.getRoom(rid)?.e2eKeyId ?? '') === type)
		);
	}

	private async loadUserKeys(password: string, generation: number): Promise<void> {
		const span = this.log.span('loadUserKeys');
		const encryptedKeys = this.db_keys?.filter(({ type }) => type !== Rsa.KEY_TYPE) ?? [];

		const [newestType] = getSupportedKeyTypes();
		if (this.needsKeyType(newestType) && !encryptedKeys.some(({ type }) => type === newestType)) {
			try {
				const createdKey = await this.createUserKey(newestType, password, generation);
				encryptedKeys.push(...(createdKey ? [createdKey] : []));
			} catch (error) {
				span.set('error', error).error('Error creating the user key');
			}
		}

		const userKeys: IUserE2EKey[] = [];
		for (const key of encryptedKeys) {
			try {
				userKeys.push({ ...key, private_key: await this.keychain.decryptKey(key.private_key, password) });
			} catch (error) {
				span.set('error', error).error(`Error loading the user key: ${key.type}`);
			}
		}

		if (this.isStale(generation) || !userKeys.length) {
			return;
		}

		this.userKeys = userKeys;
		await this.store('keys', JSON.stringify(userKeys), generation);
	}

	private async getStoredUserKeys(): Promise<IUserE2EKey[]> {
		const keys: IUserE2EKey[] = JSON.parse((await this.withStorage((storage) => storage.get('keys'))) ?? '[]');
		return keys;
	}

	async acceptSuggestedKey(rid: string): Promise<void> {
		await this.dependencies.rest.post('/v1/e2e.acceptSuggestedGroupKey', {
			rid,
		});
	}

	async rejectSuggestedKey(rid: string): Promise<void> {
		await this.dependencies.rest.post('/v1/e2e.rejectSuggestedGroupKey', {
			rid,
		});
	}

	private storageQueue: Promise<unknown> = Promise.resolve();

	/** Runs one storage operation at a time, so that a write in progress never lands after the removal of a logout. */
	private withStorage<T>(operation: (storage: E2EStorage) => Promise<T>): Promise<T> {
		const result = this.storageQueue.then(() => operation(this.dependencies.storage));
		this.storageQueue = result.catch(() => undefined);
		return result;
	}

	/** Stores nothing when the session of `generation` ended. */
	private store(key: E2EStorageKey, value: string, generation: number): Promise<void> {
		return this.withStorage(async (storage) => {
			if (!this.isStale(generation)) {
				await storage.set(key, value);
			}
		});
	}

	private async clearStorage(): Promise<void> {
		await Promise.all(
			(['publicKey', 'privateKey', 'randomPassword', 'keys'] as const).map((key) => this.withStorage((storage) => storage.remove(key))),
		);
	}

	async getStoredKeys(): Promise<KeyPair> {
		return this.withStorage(async (storage) => ({
			public_key: await storage.get('publicKey'),
			private_key: await storage.get('privateKey'),
		}));
	}

	initiateHandshake() {
		Object.values(this.instancesByRoomId).forEach((e2eRoom) => {
			if (e2eRoom.isWaitingKeys()) {
				e2eRoom.keyReceived();
				return;
			}
			void e2eRoom.handshake();
		});
	}

	/** The generated password that the user still has to save. */
	getPasswordToSave(): Promise<string | null> {
		return this.withStorage((storage) => storage.get('randomPassword'));
	}

	async confirmPasswordSaved(): Promise<void> {
		const generation = this.startGeneration;
		await this.withStorage((storage) => storage.remove('randomPassword'));
		if (!this.isStale(generation)) {
			this.setState('READY');
		}
	}

	/**
	 * Loads the user's keys, or creates them. When the keys are on the server only, the state becomes `ENTER_PASSWORD`, and
	 * `unlock` continues the start.
	 */
	async startClient(userId: string): Promise<void> {
		const span = this.log.span('startClient');
		// A start that failed, for example with no network, can be tried again.
		if (this.userId === userId && this.state !== 'ERROR') {
			return;
		}

		span.info(this.state);

		if (this.userId && this.userId !== userId) {
			// Another user logged in on this page with no logout (login with a token). The stored keys and the saved
			// password are not stored per user, so drop the previous user's session before the new one reads them.
			const stopping = this.stopClient();
			const stoppedGeneration = this.startGeneration;
			await stopping;
			// Another start ran while this one waited for the stop: that start is newer and owns the session.
			if (this.isStale(stoppedGeneration)) {
				return;
			}
		}

		const generation = ++this.startGeneration;
		this.userId = userId;
		this.keychain = new Keychain(userId);

		await this.loadKeysFromDB(generation);

		// A logout or a start for another user happened while this one waited: that session owns the keys now.
		if (this.isStale(generation)) {
			return;
		}

		const keys = await this.failingAsError(generation, () => this.loadStoredKeys(generation));
		if (this.isStale(generation)) {
			return;
		}

		if (this.db_private_key && !keys.private_key) {
			this.setState('ENTER_PASSWORD');
			return;
		}

		await this.finishStart(keys, generation);
	}

	/** Drops stored keys that are not this account's: the logout of another user can have failed to remove them. */
	private async loadStoredKeys(generation: number): Promise<KeyPair> {
		const { private_key } = await this.getStoredKeys();
		if (private_key && this.db_public_key && isKeyPair(private_key, this.db_public_key)) {
			const userKeys = await this.getStoredUserKeys();
			if (!this.isStale(generation)) {
				this.userKeys = userKeys;
			}
			return { public_key: this.db_public_key, private_key };
		}
		// After `closeClient` there is no public key to compare with, and the stored keys have to stay.
		if (!this.isStale(generation)) {
			await this.clearStorage();
		}
		return { public_key: null, private_key: null };
	}

	/** Puts the session in `ERROR`, from which it can start again, when `run` fails. */
	private async failingAsError<T>(generation: number, run: () => Promise<T>): Promise<T> {
		try {
			return await run();
		} catch (error) {
			if (!this.isStale(generation) && this.state !== 'ERROR') {
				this.setState('ERROR');
			}
			throw error;
		}
	}

	/** Whether the server has a private key for `unlock` to open. */
	canUnlock(): boolean {
		return Boolean(this.db_private_key);
	}

	needsPasswordForNewKey(): boolean {
		return this.canUnlock() && this.isUserKeyMissing(this.roomKeyType);
	}

	private pendingUnlock: Promise<boolean> | undefined;

	/**
	 * Opens the private key with the user's password. Rejects when the password is wrong, and resolves to `false` when the
	 * session ended meanwhile. Concurrent callers share the unlock in progress.
	 */
	unlock(password: string): Promise<boolean> {
		if (this.pendingUnlock) {
			return this.pendingUnlock;
		}

		const unlocking: Promise<boolean> = this.openPrivateKey(password).finally(() => {
			// After stopClient, the unlock of a newer session can be in progress.
			if (this.pendingUnlock === unlocking) {
				this.pendingUnlock = undefined;
			}
		});
		this.pendingUnlock = unlocking;

		return unlocking;
	}

	private async openPrivateKey(password: string): Promise<boolean> {
		const generation = this.startGeneration;
		// The password can have changed since the start, here or on another device.
		await this.fetchKeysFromDB(generation).catch((error) =>
			this.log.span('openPrivateKey').set('error', error).warn('Using the loaded keys'),
		);
		if (this.isStale(generation)) {
			return false;
		}

		if (!this.db_private_key) {
			throw new Error('No private key to unlock');
		}

		const private_key = await this.keychain.decryptKey(this.db_private_key, password);
		if (this.isStale(generation)) {
			return false;
		}

		await this.loadUserKeys(password, generation);
		await this.finishStart({ public_key: this.db_public_key ?? null, private_key }, generation);
		return !this.isStale(generation);
	}

	private finishStart(keys: KeyPair, generation: number): Promise<void> {
		return this.failingAsError(generation, async () => {
			try {
				await this.useKeys(keys, generation);
			} catch (error) {
				// The session ended meanwhile: the failure belongs to the previous one.
				if (!this.isStale(generation)) {
					throw error;
				}
			}
		});
	}

	private async useKeys({ public_key, private_key }: KeyPair, generation: number): Promise<void> {
		if (public_key && private_key) {
			await this.loadKeys({ public_key, private_key }, generation);
		} else {
			await this.createAndLoadKeys(generation);
		}

		if (this.isStale(generation)) {
			return;
		}

		// Room keys are shared once READY, so the server must have the public key they are encrypted for.
		if (!this.db_public_key || !this.db_private_key) {
			const keys = await this.getStoredKeys();
			const password = await this.createRandomPassword(generation);
			if (this.isStale(generation)) {
				return;
			}
			await this.persistKeys(keys, password, generation);
			if (this.isStale(generation)) {
				return;
			}
			await this.loadUserKeys(password, generation);
			if (this.isStale(generation)) {
				return;
			}
		}

		this.setState('READY');

		const passwordToSave = await this.getPasswordToSave();
		if (passwordToSave && !this.isStale(generation)) {
			this.setState('SAVE_PASSWORD');
		}
	}

	private isStale(generation: number): boolean {
		return generation !== this.startGeneration;
	}

	/** The user of the session, from `startClient` until it ends. */
	get activeUserId(): string | undefined {
		return this.userId || undefined;
	}

	/** Ends the session and removes the user's keys from the device, for a logout. */
	async stopClient(): Promise<void> {
		// Every E2EE item in storage belongs to this user. The next user on this device must not read any of them.
		const cleared = this.clearStorage();
		this.closeClient();
		await cleared;
	}

	/** Ends the session and keeps the keys on the device, for a user who stays logged in, such as on a workspace switch. */
	closeClient(): void {
		const span = this.log.span('closeClient');
		span.info(this.state);
		this.startGeneration++;

		this.instancesByRoomId = {};
		this.privateKey = undefined;
		this.publicKey = undefined;
		this.db_public_key = undefined;
		this.db_private_key = undefined;
		this.db_keys = undefined;
		this.userKeys = [];
		this.userId = false;
		if (this.keyDistributionInterval) {
			clearInterval(this.keyDistributionInterval);
		}
		this.keyDistributionInterval = null;
		this.pendingSubscriptionKeysRequest = undefined;
		this.pendingUnlock = undefined;
		this.setState('DISABLED');
	}

	async changePassword(newPassword: string): Promise<void> {
		const generation = this.startGeneration;
		const keys = await this.getStoredKeys();
		await this.persistKeys(keys, newPassword, generation, { force: true });

		if (await this.getPasswordToSave()) {
			await this.store('randomPassword', newPassword, generation);
		}
	}

	private async fetchKeysFromDB(generation: number): Promise<void> {
		const { keys, public_key, private_key } = await this.dependencies.rest.get('/v1/e2e.fetchMyKeys');
		if (this.isStale(generation)) {
			return;
		}

		const rsaKey = keys?.find(({ type }) => type === Rsa.KEY_TYPE) ?? { public_key, private_key };
		this.db_public_key = rsaKey.public_key;
		this.db_private_key = rsaKey.private_key;
		this.db_keys = keys;
	}

	async loadKeysFromDB(generation = this.startGeneration): Promise<void> {
		const span = this.log.span('loadKeysFromDB');
		try {
			this.setState('LOADING_KEYS');
			await this.fetchKeysFromDB(generation);

			// The session ended while the request was in flight: these keys belong to the previous user.
			if (this.isStale(generation)) {
				return;
			}

			span.info('fetched keys from db');
		} catch (error) {
			// The session ended while the request was in flight: the failure belongs to the previous session.
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.error('Error fetching RSA keys: ', error);
			// Stop any process since we can't communicate with the server
			// to get the keys. This prevents new key generation
			throw error;
		}
	}

	async loadKeys(
		{ public_key, private_key }: { public_key: string; private_key: string },
		generation = this.startGeneration,
	): Promise<void> {
		const span = this.log.span('loadKeys');
		if (this.isStale(generation)) {
			return;
		}
		this.publicKey = public_key;
		await this.store('publicKey', public_key, generation);

		try {
			const privateKey = await Rsa.importPrivateKey(JSON.parse(private_key));
			if (this.isStale(generation)) {
				return;
			}
			this.privateKey = privateKey;

			await this.store('privateKey', private_key, generation);
		} catch (error) {
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.error('Error importing private key: ', error);
			throw error;
		}
	}

	async createAndLoadKeys(generation = this.startGeneration): Promise<void> {
		const span = this.log.span('createAndLoadKeys');
		if (this.isStale(generation)) {
			return;
		}
		// Could not obtain public-private keypair from server.
		this.setState('LOADING_KEYS');
		let keyPair;
		try {
			keyPair = await Rsa.generate();
			if (this.isStale(generation)) {
				return;
			}
			this.privateKey = keyPair.privateKey;
		} catch (error) {
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.set('error', error).error('Error generating key');
			throw error;
		}

		try {
			const publicKey = await Rsa.exportPublicKey(keyPair.publicKey);
			if (this.isStale(generation)) {
				return;
			}

			this.publicKey = JSON.stringify(publicKey);
			await this.store('publicKey', this.publicKey, generation);
		} catch (error) {
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.set('error', error).error('Error exporting public key');
			throw error;
		}

		try {
			const privateKey = await Rsa.exportPrivateKey(keyPair.privateKey);
			if (this.isStale(generation)) {
				return;
			}

			await this.store('privateKey', JSON.stringify(privateKey), generation);
		} catch (error) {
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.set('error', error).error('Error exporting private key');
			throw error;
		}

		await this.requestSubscriptionKeys();
	}

	private pendingSubscriptionKeysRequest: Promise<void> | undefined;

	// The server checks every room in one call, so concurrent callers share the request in flight.
	requestSubscriptionKeys(): Promise<void> {
		if (this.pendingSubscriptionKeysRequest) {
			return this.pendingSubscriptionKeysRequest;
		}

		const request: Promise<void> = this.dependencies.rest
			.post('/v1/e2e.requestSubscriptionKeys')
			.then(() => undefined)
			.finally(() => {
				// After stopClient, a newer request can be in flight. Only the request that set the field clears it.
				if (this.pendingSubscriptionKeysRequest === request) {
					this.pendingSubscriptionKeysRequest = undefined;
				}
			});
		this.pendingSubscriptionKeysRequest = request;

		return request;
	}

	async createRandomPassword(generation = this.startGeneration): Promise<string> {
		const randomPassword = await generatePassphrase();
		await this.store('randomPassword', randomPassword, generation);
		return randomPassword;
	}

	async decryptFileContent(file: IUploadWithUser): Promise<IUploadWithUser> {
		if (!file.rid || !hasEncryptedContent(file)) {
			return file;
		}

		const e2eRoom = await this.getInstanceByRoomId(file.rid);

		if (!e2eRoom) {
			return file;
		}

		return e2eRoom.decryptContent(file);
	}

	async decryptMessage(
		message: IMessage | IE2EEMessage,
		{ source = 'message', quoteDepth }: { source?: DecryptSource; quoteDepth?: number } = {},
	): Promise<IMessage> {
		// A deleted message arrives as an update that turns it into a system message.
		if (message.t === 'rm') {
			this.emit('MESSAGE_DELETED', message);
			return message;
		}

		if (message.t !== 'e2e' || message.e2e === 'done') {
			return message;
		}

		const finishDecrypt = this.startDecrypt(source);
		const e2eRoom = await this.getInstanceByRoomId(message.rid);

		if (!e2eRoom) {
			return message;
		}

		const decrypted = (await e2eRoom.decryptMessage(message)) as IE2EEMessage;
		const completed = quoteDepth === 0 ? decrypted : await this.resolveQuotes(decrypted, quoteDepth);

		finishDecrypt(completed, message);

		return completed;
	}

	private async resolveQuotes(message: IE2EEMessage, depth?: number): Promise<IE2EEMessage> {
		const decrypt = (quoted: IMessage, quoteDepth: number) => this.decryptMessage(quoted, { quoteDepth });
		return this.dependencies.resolveQuotes?.(message, { depth, decrypt }) ?? message;
	}

	/** Calls the observer when the decryption of a message starts. */
	observeDecrypts(observer: DecryptObserver): () => void {
		this.decryptObservers.add(observer);
		return () => {
			this.decryptObservers.delete(observer);
		};
	}

	/** Tells the observers that a decryption starts. Call the returned function with its result. */
	startDecrypt(source: DecryptSource): (decrypted: IMessage, encrypted: IMessage) => void {
		const generation = this.startGeneration;
		const listeners = Array.from(this.decryptObservers, (observer) => observer(source));
		return (decrypted, encrypted) => {
			if (!this.isStale(generation)) {
				listeners.forEach((listener) => listener(decrypted, encrypted));
			}
		};
	}

	async decryptPinnedMessage(message: IE2EEPinnedMessage) {
		const span = this.log.span('decryptPinnedMessage');
		const [pinnedMessage] = message.attachments;

		if (!pinnedMessage) {
			span.warn('No pinned message found');
			return message;
		}

		const e2eRoom = await this.getInstanceByRoomId(message.rid);

		if (!e2eRoom) {
			span.warn('No e2eRoom found');
			return message;
		}

		const data = await e2eRoom.decrypt(pinnedMessage.content);

		// TODO(@cardoso): review backward compatibility
		message.attachments[0].text = data.msg;

		span.info('pinned message decrypted');
		return message;
	}

	async decryptSubscription(subscription: E2ESubscription): Promise<void> {
		const span = this.log.span('decryptSubscription');
		const e2eRoom = await this.getInstanceByRoomId(subscription.rid);
		span.info(subscription._id);

		if (!e2eRoom) {
			span.warn('no e2eRoom found');
			return;
		}

		if (e2eRoom.isReady()) {
			span.info('e2e room ready');
			await e2eRoom.decryptSubscription();
			return;
		}

		e2eRoom.once('READY', async () => {
			span.info('e2e room ready');
			await e2eRoom.decryptSubscription();
		});
	}

	async decryptSubscriptions(): Promise<void> {
		const subscriptions = this.dependencies.records.filterSubscriptions((subscription) => !!subscription.encrypted);

		await this.handleSubscriptions(subscriptions, (subscription) => this.decryptSubscription(subscription));
	}

	async getSuggestedE2EEKeys(
		usersWaitingForE2EKeys: Record<IRoom['_id'], { _id: IUser['_id']; public_key?: string; keys?: IUserE2EPublicKey[] }[]>,
	) {
		const roomIds = Object.keys(usersWaitingForE2EKeys);
		return Object.fromEntries(
			(
				await Promise.all(
					roomIds.map(async (room) => {
						const e2eRoom = await this.getInstanceByRoomId(room);

						if (!e2eRoom) {
							return;
						}
						const usersWithKeys = await e2eRoom.encryptGroupKeyForParticipantsWaitingForTheKeys(usersWaitingForE2EKeys[room]);

						if (!usersWithKeys?.length) {
							return;
						}

						return [room, usersWithKeys] as const;
					}),
				)
			).filter((entry) => entry !== undefined),
		);
	}

	async getSample(roomIds: string[], limit = 3): Promise<string[]> {
		if (limit === 0) {
			return [];
		}

		const randomRoomIds = sampleRooms(roomIds);

		const sampleIds: string[] = [];
		for (const roomId of randomRoomIds) {
			const e2eroom = await this.getInstanceByRoomId(roomId);
			if (!e2eroom?.hasSessionKey()) {
				continue;
			}

			sampleIds.push(roomId);
		}

		if (!sampleIds.length) {
			return this.getSample(roomIds, limit - 1);
		}

		return sampleIds;
	}

	getUserId(): string {
		if (!this.userId) {
			throw new Error('No userId found');
		}
		return this.userId;
	}

	async initiateKeyDistribution() {
		if (this.keyDistributionInterval) {
			return;
		}

		// Members this user cannot serve, until the queue of the room changes.
		const queuesWithNobodyToServe = new Map<IRoom['_id'], number | undefined>();
		const lastQueuedAt = (record: IRoom) => record.usersWaitingForE2EKeys?.at(-1)?.ts.getTime();

		const predicate = (record: IRoom) =>
			Boolean('usersWaitingForE2EKeys' in record && record.usersWaitingForE2EKeys?.every((user) => user.userId !== this.getUserId())) &&
			queuesWithNobodyToServe.get(record._id) !== lastQueuedAt(record);

		const span = this.log.span('initiateKeyDistribution');
		const keyDistribution = async () => {
			const queues = new Map(this.dependencies.records.filterRooms(predicate).map((room) => [room._id, lastQueuedAt(room)]));

			if (!queues.size) {
				return;
			}

			// Prevent function from running and doing nothing when theres something to do
			const sampleIds = await this.getSample([...queues.keys()]);

			if (!sampleIds.length) {
				return;
			}

			try {
				const { usersWaitingForE2EKeys = {} } = await this.dependencies.rest.get('/v1/e2e.fetchUsersWaitingForGroupKey', {
					roomIds: sampleIds,
				});

				if (!Object.keys(usersWaitingForE2EKeys).length) {
					return;
				}

				const userKeysWithRooms = await this.getSuggestedE2EEKeys(usersWaitingForE2EKeys);

				for (const rid of Object.keys(usersWaitingForE2EKeys)) {
					if (!userKeysWithRooms[rid] && (await this.getInstanceByRoomId(rid))?.isReady()) {
						queuesWithNobodyToServe.set(rid, queues.get(rid));
					}
				}

				if (!Object.keys(userKeysWithRooms).length) {
					return;
				}

				await this.dependencies.rest.post('/v1/e2e.provideUsersSuggestedGroupKeys', { usersSuggestedGroupKeys: userKeysWithRooms });
			} catch (error) {
				return span.error('Error distributing keys', error);
			}
		};

		// The interval is set before the first run ends, so that stopping meanwhile clears it.
		this.keyDistributionInterval = setInterval(keyDistribution, 10000);
		await keyDistribution();
	}
}
