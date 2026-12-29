import type {
	IE2EEMessage,
	IMessage,
	IRoom,
	ISubscription,
	IUser,
	IUserE2EPublicKey,
	AtLeast,
	EncryptedMessageContent,
	EncryptedContent,
} from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';

import * as Rsa from './crypto/rsa';
import { randomUUID } from './crypto/shared';
import type { ContentKind, DecryptedContent } from './messageContent';
import { RoomCipher, type ExportedOldKey, type WithDecryptFailure } from './roomCipher';
import type { E2ESession } from './session';
import type { E2ERoomState } from './states';
import { getWrappedKeyId } from './wrappedRoomKey';

const PAUSED = Symbol('PAUSED');

type Participant = { _id: IUser['_id']; public_key?: string; keys?: IUserE2EPublicKey[] };

const isRoomKeyAlreadyExistsError = async (error: Response): Promise<boolean> => {
	try {
		const body = await error.clone().json();
		return body?.errorType === 'error-room-e2e-key-already-exists';
	} catch {
		return false;
	}
};

type Mutations = { [k in E2ERoomState]?: E2ERoomState[] };

const permitedMutations: Mutations = {
	NOT_STARTED: ['ESTABLISHING', 'DISABLED', 'KEYS_RECEIVED'],
	READY: ['DISABLED', 'CREATING_KEYS', 'WAITING_KEYS'],
	ERROR: ['KEYS_RECEIVED', 'NOT_STARTED'],
	WAITING_KEYS: ['KEYS_RECEIVED', 'ERROR', 'DISABLED'],
	ESTABLISHING: ['READY', 'KEYS_RECEIVED', 'ERROR', 'DISABLED', 'WAITING_KEYS', 'CREATING_KEYS'],
};

const filterMutation = (currentState: E2ERoomState | undefined, nextState: E2ERoomState): E2ERoomState | false => {
	// When state is undefined, allow it to be moved
	if (!currentState) {
		return nextState;
	}

	if (currentState === nextState) {
		return nextState === 'ERROR' ? 'ERROR' : false;
	}

	if (!(currentState in permitedMutations)) {
		return nextState;
	}

	if (permitedMutations?.[currentState]?.includes(nextState)) {
		return nextState;
	}

	return false;
};

type RoomSession = Pick<
	E2ESession,
	'dependencies' | 'getOwnKey' | 'isReady' | 'isUserKeyMissing' | 'privateKeys' | 'requestSubscriptionKeys' | 'roomLog' | 'startDecrypt'
>;

export class E2ERoom extends Emitter {
	state: E2ERoomState | undefined = undefined;

	[PAUSED]: boolean | undefined = undefined;

	userId: string;

	roomId: string;

	typeOfRoom: string;

	roomKeyId: string | undefined;

	private readonly cipher = new RoomCipher({
		getPrivateKeys: () => this.session.privateKeys,
		onError: (message, error) => this.session.roomLog.span('cipher').set('rid', this.roomId).set('error', error).error(message),
	});

	private upgradeKeyId: string | undefined;

	private oldRoomKeysLoaded: Promise<void> = Promise.resolve();

	constructor(
		userId: string,
		room: IRoom,
		private readonly session: RoomSession,
	) {
		super();

		this.userId = userId;
		this.roomId = room._id;
		this.typeOfRoom = room.t;
		this.roomKeyId = room.e2eKeyId;

		// A key reset by another member discards the old keys, so each `READY` loads them again.
		this.on('READY', async () => {
			this.oldRoomKeysLoaded = this.decryptOldRoomKeys();
			await this.oldRoomKeysLoaded;
			return this.decryptPendingMessages();
		});
		this.once('READY', () => this.decryptSubscription());
		this.on('STATE_CHANGED', () => this.handshake());

		this.setState('NOT_STARTED');
	}

	private get records() {
		return this.session.dependencies.records;
	}

	/** Resolves when the old room keys, which each `READY` loads, are in memory. */
	whenOldRoomKeysLoaded(): Promise<void> {
		return this.oldRoomKeysLoaded;
	}

	hasSessionKey() {
		return !!this.cipher.key;
	}

	getState() {
		if (!this.isWaitingKeys()) {
			return this.state;
		}
		const { E2EKey, E2ESuggestedKey } = this.records.getSubscription(this.roomId) ?? {};
		return this.session.isUserKeyMissing(E2EKey ?? E2ESuggestedKey) ? 'WAITING_USER_KEY' : this.state;
	}

	setState(requestedState: E2ERoomState) {
		const span = this.session.roomLog.span('setState');
		const currentState = this.state;
		const nextState = filterMutation(currentState, requestedState);

		if (!nextState) {
			span.error(`${currentState} -> ${requestedState}`);
			return;
		}

		this.state = nextState;
		span.info(`${currentState} -> ${nextState}`);
		this.emit('STATE_CHANGED', currentState);
		this.emit(nextState, this);
	}

	isReady() {
		return this.state === 'READY';
	}

	isDisabled() {
		return this.state === 'DISABLED';
	}

	enable() {
		if (this.state === 'READY') {
			return;
		}

		this.setState('READY');
	}

	disable() {
		this.setState('DISABLED');
	}

	pause() {
		this[PAUSED] = true;
		this.emit('PAUSED', true);
	}

	resume() {
		this[PAUSED] = false;
		this.emit('PAUSED', false);
	}

	keyReceived() {
		this.setState('KEYS_RECEIVED');
	}

	async shouldConvertSentMessages(message: { msg?: string }): Promise<boolean> {
		if (!this.isReady() || this[PAUSED]) {
			return false;
		}

		if (this[PAUSED] === undefined) {
			return new Promise((resolve) => {
				this.once('PAUSED', () => resolve(this.shouldConvertSentMessages(message)));
			});
		}

		if (message.msg?.[0] === '/') {
			return false;
		}

		return true;
	}

	shouldConvertReceivedMessages() {
		return this.isReady();
	}

	isWaitingKeys() {
		return this.state === 'WAITING_KEYS';
	}

	get keyID() {
		return this.cipher.keyID;
	}

	async decryptSubscription() {
		const span = this.session.roomLog.span('decryptSubscription');
		const subscription = this.records.getSubscription(this.roomId);

		if (!subscription) {
			span.warn('no subscription found');
			return;
		}

		const { lastMessage } = subscription;

		if (lastMessage === undefined) {
			span.warn('no lastMessage found');
			return;
		}

		if (lastMessage.t !== 'e2e') {
			span.warn('nothing to do');
			return;
		}

		const finishDecrypt = this.session.startDecrypt('lastMessage');
		const message = await this.decryptMessage(lastMessage);
		finishDecrypt(message, lastMessage);

		if (message.msg !== subscription.lastMessage?.msg) {
			span.info('decryptSubscriptions updating lastMessage');
			this.records.updateLastMessage(this.roomId, (current) =>
				current._id === lastMessage._id &&
				current.msg === lastMessage.msg &&
				current.content?.ciphertext === lastMessage.content?.ciphertext
					? message
					: current,
			);
		}

		span.info('decryptSubscriptions Done');
	}

	async decryptOldRoomKeys() {
		await this.cipher.importOldKeys(this.records.getSubscription(this.roomId)?.oldRoomKeys);
	}

	async decryptPendingMessages() {
		await this.records.decryptPendingMessages(this.roomId, (message) => this.decryptMessage(message));
	}

	// Initiates E2E Encryption
	async handshake() {
		const span = this.session.roomLog.span('handshake');
		if (!this.session.isReady()) {
			return;
		}

		if (this.state !== 'KEYS_RECEIVED' && this.state !== 'NOT_STARTED') {
			return;
		}

		this.setState('ESTABLISHING');

		try {
			const groupKey = this.records.getSubscription(this.roomId)?.E2EKey;
			if (groupKey && this.isCurrentRoomKey(groupKey)) {
				const imported = await this.importGroupKey(groupKey);
				this.setState(imported ? 'READY' : 'WAITING_KEYS');
				span.info(imported ? 'Group key imported' : 'Group key not imported');
				return;
			}
		} catch (error) {
			this.setState('ERROR');
			span.error('Error fetching group key', error);
			return;
		}

		try {
			const room = this.records.getRoom(this.roomId);
			span.set('room', room);
			if (!room?.e2eKeyId) {
				this.setState('CREATING_KEYS');
				const created = await this.createGroupKey();
				if (!created) {
					// another member won the race
					this.setState('WAITING_KEYS');
					if (this.records.getSubscription(this.roomId)?.E2EKey) {
						this.keyReceived();
					}
					return;
				}
				this.setState('READY');
				return;
			}

			this.setState('WAITING_KEYS');
			span.info('Requesting room key');
			await this.session.requestSubscriptionKeys().catch((error) => span.set('error', error).error('Error requesting room key'));
		} catch (error) {
			span.set('error', error);
			span.error('Error during handshake');
			this.setState('ERROR');
		}
	}

	isSupportedRoomType(type: string) {
		return this.session.dependencies.supportsRoomType(type);
	}

	private get currentRoomKeyId(): string | undefined {
		return this.session.dependencies.records.getRoom(this.roomId)?.e2eKeyId ?? this.roomKeyId;
	}

	/** After a reset, a key of before it can still arrive. Used as the new one, it would write messages nobody can read. */
	isCurrentRoomKey(wrappedKey: string): boolean {
		const roomKeyId = this.currentRoomKeyId;
		// A malformed key has no ID, and the import reports it.
		const kid = getWrappedKeyId(wrappedKey);
		if (!roomKeyId || !kid || kid === roomKeyId) {
			return true;
		}

		// Before 7.0 each client took the ID from the start of the encoded key, whatever the ID of the room was.
		const isLegacyId = (id: string) => id.startsWith('eyJ');
		const wasReset = roomKeyId !== this.roomKeyId;
		return isLegacyId(kid) && (isLegacyId(roomKeyId) || !wasReset);
	}

	/** Another member wrote this key, so a malformed one counts as refused. */
	async importSuggestedKey(suggestedKey: string): Promise<boolean> {
		try {
			return this.isCurrentRoomKey(suggestedKey) && (await this.importGroupKey(suggestedKey));
		} catch (error) {
			this.session.roomLog.span('importSuggestedKey').set('error', error).error('Malformed suggested key');
			return false;
		}
	}

	/** Resolves to `false` when the private key does not open the key, and throws when the key is malformed. */
	importGroupKey(groupKey: string): Promise<boolean> {
		return this.cipher.importKey(groupKey, this.currentRoomKeyId);
	}

	private getRecipients(participants: Participant[]) {
		const { wrappingKeyType } = this.cipher;
		return participants.flatMap(({ _id, public_key, keys = [{ type: Rsa.KEY_TYPE, public_key: public_key ?? '' }] }) => {
			const publicKey = keys.find(({ type }) => type === wrappingKeyType)?.public_key;
			return publicKey ? [{ _id, publicKey }] : [];
		});
	}

	async createGroupKey(): Promise<boolean> {
		const span = this.session.roomLog.span('createGroupKey');
		const { type, publicKey } = this.session.getOwnKey();
		const keyID = await this.cipher.createKey(type);

		const key = publicKey && (await this.encryptGroupKeyForParticipant(publicKey));
		if (!key) {
			throw new Error('Could not encrypt the room key for the user');
		}

		try {
			await this.session.dependencies.rest.post('/v1/e2e.setRoomKeyID', { rid: this.roomId, keyID, key });
		} catch (error) {
			if (error instanceof Response && (await isRoomKeyAlreadyExistsError(error))) {
				span.info('Room key already established by another member; discarding local key');
				this.cipher.discardKey();
				return false;
			}
			throw error;
		}
		await this.encryptKeyForOtherParticipants();
		return true;
	}

	async resetRoomKey() {
		const span = this.session.roomLog.span('resetRoomKey');

		const { type, publicKey } = this.session.getOwnKey();
		if (!publicKey) {
			span.error('No public key found');
			return;
		}

		this.setState('CREATING_KEYS');
		try {
			const e2eKeyId = await this.cipher.createKey(type);

			const e2eNewKeys = { e2eKeyId, e2eKey: await this.encryptGroupKeyForParticipant(publicKey) };

			this.setState('READY');
			span.set('kid', this.keyID).info('Room key reset successfully');

			return e2eNewKeys;
		} catch (error) {
			span.error('Error resetting room key', error);
			throw error;
		}
	}

	async upgradeGroupKey(): Promise<void> {
		const span = this.session.roomLog.span('upgradeGroupKey');
		const { type, publicKey } = this.session.getOwnKey();
		const { keyID: previousKeyId, exportedKey: previousKey, wrappingKeyType } = this.cipher;
		if (
			this.upgradeKeyId ||
			type === Rsa.KEY_TYPE ||
			wrappingKeyType !== Rsa.KEY_TYPE ||
			!this.isReady() ||
			!previousKeyId ||
			!previousKey ||
			!publicKey
		) {
			return;
		}

		const keyID = randomUUID();
		this.upgradeKeyId = keyID;

		try {
			await this.whenOldRoomKeysLoaded();
			const roomKey = await this.cipher.generateKey(keyID, type);
			await this.session.dependencies.rest.post('/v1/e2e.resetRoomKey', {
				rid: this.roomId,
				e2eKeyId: keyID,
				e2eKey: await this.cipher.wrapKeyFor(publicKey, roomKey),
				currentE2eKeyId: previousKeyId,
			});
			this.cipher.upgradeKey(roomKey);
			span.set('kid', keyID).info('Room key upgraded');
		} catch (error) {
			span.set('error', error).warn('Room key not upgraded');
			return;
		} finally {
			this.upgradeKeyId = undefined;
		}

		const olderKeys = (await this.cipher.exportOldKeys(this.records.getSubscription(this.roomId)?.oldRoomKeys)) ?? [];
		await this.encryptKeyForOtherParticipants([
			{ e2eKeyId: previousKeyId, ts: new Date(), E2EKey: previousKey },
			...olderKeys.filter(({ e2eKeyId }) => e2eKeyId !== previousKeyId),
		]);
	}

	onRoomKeyReset(keyID: string) {
		const span = this.session.roomLog.span('onRoomKeyReset').set('key_id', keyID);

		if (this.keyID === keyID || this.upgradeKeyId === keyID) {
			span.warn('Key ID matches current key, nothing to do');
			return;
		}

		span.set('new_key_id', keyID).info('Room key has been reset');
		this.setState('WAITING_KEYS');
		this.cipher.discardKey(keyID);
		this.cipher.oldKeys = undefined;
	}

	async encryptKeyForOtherParticipants(oldRoomKeys?: ExportedOldKey[]) {
		const span = this.session.roomLog.span('encryptKeyForOtherParticipants');
		// Encrypt generated session key for every user in room and publish to subscription model.
		try {
			const mySub = this.records.getSubscription(this.roomId);
			const decryptedOldGroupKeys = oldRoomKeys ?? (await this.cipher.exportOldKeys(mySub?.oldRoomKeys));
			const { users: roomUsers } = await this.session.dependencies.rest.get('/v1/e2e.getUsersOfRoomWithoutKey', { rid: this.roomId });
			const users = this.getRecipients(roomUsers.map(({ _id, e2e }) => ({ _id, public_key: e2e?.public_key, keys: e2e?.keys })));

			if (!users.length) {
				span.info('No users to encrypt the key for');
				return;
			}

			const usersSuggestedGroupKeys: Record<
				string,
				{
					_id: IUser['_id'];
					key: string;
					oldKeys: ISubscription['suggestedOldRoomKeys'];
				}[]
			> = { [this.roomId]: [] };
			for (const user of users) {
				const encryptedGroupKey = await this.encryptGroupKeyForParticipant(user.publicKey);
				if (!encryptedGroupKey) {
					span.warn(`Could not encrypt group key for user ${user._id}`);
					continue;
				}
				if (decryptedOldGroupKeys) {
					const oldKeys = await this.encryptOldKeysForParticipant(user.publicKey, decryptedOldGroupKeys);
					if (oldKeys) {
						usersSuggestedGroupKeys[this.roomId].push({ _id: user._id, key: encryptedGroupKey, oldKeys });
						continue;
					}
				}
				usersSuggestedGroupKeys[this.roomId].push({ _id: user._id, key: encryptedGroupKey, oldKeys: undefined });
			}

			if (!usersSuggestedGroupKeys[this.roomId].length) {
				return;
			}

			await this.session.dependencies.rest.post('/v1/e2e.provideUsersSuggestedGroupKeys', { usersSuggestedGroupKeys });
		} catch (error) {
			return span.set('error', error).error('Error getting room users');
		}
	}

	private async encryptOldKeysForParticipant(publicKey: string, oldKeys: ExportedOldKey[]) {
		if (!oldKeys.length) {
			return;
		}

		try {
			return await this.cipher.wrapOldKeysFor(publicKey, oldKeys);
		} catch (error) {
			this.session.roomLog.span('encryptOldKeysForParticipant').set('error', error).error('failed to encrypt old keys for participant');
			return undefined;
		}
	}

	async encryptGroupKeyForParticipant(publicKey: string) {
		try {
			return await this.cipher.wrapKeyFor(publicKey);
		} catch (error) {
			this.session.roomLog.span('encryptGroupKeyForParticipant').set('error', error).error('Error encrypting the group key');
			return undefined;
		}
	}

	encryptMessageContent(content: object) {
		return this.cipher.encrypt(content);
	}

	async encryptMessage(message: AtLeast<IMessage, '_id' | 'rid' | 'msg'>): Promise<IE2EEMessage> {
		return (await this.cipher.encryptMessage(message)) as IE2EEMessage;
	}

	async decryptContent<T extends EncryptedMessageContent>(data: T) {
		const content = await this.decrypt(data.content, 'upload');
		Object.assign(data, content);
		return data;
	}

	// Decrypt messages
	async decryptMessage(message: IMessage | IE2EEMessage): Promise<IE2EEMessage | IMessage> {
		if (message.t !== 'e2e' || message.e2e === 'done') {
			return message;
		}

		const { message: decrypted, failure } = await this.cipher.decryptMessage(message);

		return {
			...decrypted,
			e2e: 'done' as const,
			...(failure && { msg: this.session.dependencies.describeFailure(failure), decryptFailure: failure }),
		};
	}

	/** With `decryptFailure`, `msg` is the placeholder text, not the message. */
	async decrypt(message: string | EncryptedContent, kind: ContentKind = 'message'): Promise<DecryptedContent & WithDecryptFailure> {
		const { content, failure } = await this.cipher.decrypt(message, kind);
		return failure ? { msg: this.session.dependencies.describeFailure(failure), decryptFailure: failure } : content;
	}

	onStateChange(cb: () => void) {
		this.on('STATE_CHANGED', cb);
		return () => this.off('STATE_CHANGED', cb);
	}

	async encryptGroupKeyForParticipantsWaitingForTheKeys(users: Participant[]) {
		if (!this.isReady()) {
			return;
		}

		const recipients = this.getRecipients(users);
		if (!recipients.length) {
			return;
		}

		const mySub = this.records.getSubscription(this.roomId);
		const decryptedOldGroupKeys = await this.cipher.exportOldKeys(mySub?.oldRoomKeys);
		const usersWithKeys = await Promise.all(
			recipients.map(async ({ _id, publicKey }) => {
				const key = await this.encryptGroupKeyForParticipant(publicKey);
				if (!key) {
					return;
				}
				const oldKeys = decryptedOldGroupKeys && (await this.encryptOldKeysForParticipant(publicKey, decryptedOldGroupKeys));
				return { _id, key, oldKeys: oldKeys || undefined };
			}),
		);

		return usersWithKeys.filter((user) => user !== undefined);
	}
}
