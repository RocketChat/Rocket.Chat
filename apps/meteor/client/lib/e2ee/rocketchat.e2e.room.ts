import type {
	IE2EEMessage,
	IMessage,
	IRoom,
	ISubscription,
	IUser,
	AtLeast,
	EncryptedMessageContent,
	EncryptedContent,
} from '@rocket.chat/core-typings';
import {
	RoomCipher,
	encryptFile,
	type ContentKind,
	type DecryptFailure,
	type DecryptedContent,
	type ExportedOldKey,
} from '@rocket.chat/ddp-client/e2ee';
import { Emitter } from '@rocket.chat/emitter';
import { isTruthy } from '@rocket.chat/tools';

import { RoomSettingsEnum } from '../../../definition/IRoomTypeConfig';
import { t } from '../../../lib/i18n';
import { Messages, Rooms, Subscriptions } from '../../stores';
import { roomCoordinator } from '../rooms/roomCoordinator';
import { sdk } from '../SDKClient';
import type { E2ERoomState } from './E2ERoomState';
import { createLogger } from './logger';
import { e2e } from './rocketchat.e2e';

const log = createLogger('E2E:Room');

/** The text shown in place of content that could not be decrypted. */
const placeholderOf = (failure: DecryptFailure) => (failure === 'wrong-key' ? t('E2E_Key_Error') : t('E2E_indecipherable'));

const PAUSED = Symbol('PAUSED');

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

export class E2ERoom extends Emitter {
	state: E2ERoomState | undefined = undefined;

	[PAUSED]: boolean | undefined = undefined;

	userId: string;

	roomId: string;

	typeOfRoom: string;

	roomKeyId: string | undefined;

	private readonly cipher = new RoomCipher({
		getPrivateKey: () => e2e.privateKey,
		onError: (message, error) => log.span('cipher').set('rid', this.roomId).set('error', error).error(message),
	});

	private oldRoomKeysLoaded: Promise<void> = Promise.resolve();

	constructor(userId: string, room: IRoom) {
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

	/** Resolves when the old room keys, which each `READY` loads, are in memory. */
	whenOldRoomKeysLoaded(): Promise<void> {
		return this.oldRoomKeysLoaded;
	}

	hasSessionKey() {
		return !!this.cipher.key;
	}

	getState() {
		return this.state;
	}

	setState(requestedState: E2ERoomState) {
		const span = log.span('setState');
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

	async shouldConvertSentMessages(message: { msg?: string }) {
		if (!this.isReady() || this[PAUSED]) {
			return false;
		}

		if (this[PAUSED] === undefined) {
			return new Promise((resolve) => {
				this.once('PAUSED', resolve);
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
		const span = log.span('decryptSubscription');
		const subscription = Subscriptions.state.find((record) => record.rid === this.roomId);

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

		// A room that is not open has no message stream: its last message is how a new message reaches the search index.
		const indexDecrypted = e2e.bindSearchIndex();
		const message = await this.decryptMessage(lastMessage);
		indexDecrypted(message);

		if (message.msg !== subscription.lastMessage?.msg) {
			span.info('decryptSubscriptions updating lastMessage');
			Subscriptions.state.update(
				(record) => record.rid === this.roomId,
				(record) =>
					record.lastMessage?._id === lastMessage._id &&
					record.lastMessage.msg === lastMessage.msg &&
					record.lastMessage.content?.ciphertext === lastMessage.content?.ciphertext
						? { ...record, lastMessage: message }
						: record,
			);
		}

		span.info('decryptSubscriptions Done');
	}

	async decryptOldRoomKeys() {
		await this.cipher.importOldKeys(Subscriptions.state.find((record) => record.rid === this.roomId)?.oldRoomKeys);
	}

	async decryptPendingMessages() {
		await Messages.state.updateAsync(
			(record) => record.rid === this.roomId && record.t === 'e2e' && record.e2e === 'pending',
			(record) => this.decryptMessage(record as IE2EEMessage),
		);
	}

	// Initiates E2E Encryption
	async handshake() {
		const span = log.span('handshake');
		if (!e2e.isReady()) {
			return;
		}

		if (this.state !== 'KEYS_RECEIVED' && this.state !== 'NOT_STARTED') {
			return;
		}

		this.setState('ESTABLISHING');

		try {
			const groupKey = Subscriptions.state.find((record) => record.rid === this.roomId)?.E2EKey;
			if (groupKey && this.isCurrentRoomKey(groupKey)) {
				await this.importGroupKey(groupKey);
				this.setState('READY');
				span.info('Group key imported');
				return;
			}
		} catch (error) {
			this.setState('ERROR');
			span.error('Error fetching group key', error);
			return;
		}

		try {
			const room = Rooms.state.get(this.roomId);
			span.set('room', room);
			if (!room?.e2eKeyId) {
				this.setState('CREATING_KEYS');
				const created = await this.createGroupKey();
				if (!created) {
					// another member won the race
					this.setState('WAITING_KEYS');
					return;
				}
				this.setState('READY');
				return;
			}

			this.setState('WAITING_KEYS');
			span.info('Requesting room key');
			await e2e.requestSubscriptionKeys().catch((error) => span.set('error', error).error('Error requesting room key'));
		} catch (error) {
			span.set('error', error);
			span.error('Error during handshake');
			this.setState('ERROR');
		}
	}

	isSupportedRoomType(type: string) {
		return roomCoordinator.getRoomDirectives(type).allowRoomSettingChange({}, RoomSettingsEnum.E2E);
	}

	private get currentRoomKeyId(): string | undefined {
		return Rooms.state.get(this.roomId)?.e2eKeyId ?? this.roomKeyId;
	}

	/** After a reset, a key of before it can still arrive. Used as the new one, it would write messages nobody can read. */
	isCurrentRoomKey(wrappedKey: string): boolean {
		const roomKeyId = this.currentRoomKeyId;
		// The wrapped key takes the last 344 characters. A malformed one has no ID, and the import reports it.
		const kid = wrappedKey.slice(0, -344);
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
			log.span('importSuggestedKey').set('error', error).error('Malformed suggested key');
			return false;
		}
	}

	/** Resolves to `false` when the private key does not open the key, and throws when the key is malformed. */
	importGroupKey(groupKey: string): Promise<boolean> {
		return this.cipher.importKey(groupKey, this.currentRoomKeyId);
	}

	async createGroupKey(): Promise<boolean> {
		const span = log.span('createGroupKey');
		const keyID = await this.cipher.createKey();

		try {
			await sdk.rest.post('/v1/e2e.setRoomKeyID', { rid: this.roomId, keyID });
		} catch (error) {
			if (error instanceof Response && (await isRoomKeyAlreadyExistsError(error))) {
				span.info('Room key already established by another member; discarding local key');
				this.cipher.discardKey();
				return false;
			}
			throw error;
		}
		if (!e2e.publicKey) {
			span.error('No public key found');
			return true;
		}
		const myKey = await this.encryptGroupKeyForParticipant(e2e.publicKey);
		if (myKey) {
			await sdk.rest.post('/v1/e2e.updateGroupKey', {
				rid: this.roomId,
				uid: this.userId,
				key: myKey,
			});
			await this.encryptKeyForOtherParticipants();
		}
		return true;
	}

	async resetRoomKey() {
		const span = log.span('resetRoomKey');

		if (!e2e.publicKey) {
			span.error('No public key found');
			return;
		}

		this.setState('CREATING_KEYS');
		try {
			const e2eKeyId = await this.cipher.createKey();

			const e2eNewKeys = { e2eKeyId, e2eKey: await this.encryptGroupKeyForParticipant(e2e.publicKey) };

			this.setState('READY');
			span.set('kid', this.keyID).info('Room key reset successfully');

			return e2eNewKeys;
		} catch (error) {
			span.error('Error resetting room key', error);
			throw error;
		}
	}

	onRoomKeyReset(keyID: string) {
		const span = log.span('onRoomKeyReset').set('key_id', keyID);

		if (this.keyID === keyID) {
			span.warn('Key ID matches current key, nothing to do');
			return;
		}

		span.set('new_key_id', keyID).info('Room key has been reset');
		this.setState('WAITING_KEYS');
		this.cipher.discardKey(keyID);
		this.cipher.oldKeys = undefined;
	}

	async encryptKeyForOtherParticipants() {
		const span = log.span('encryptKeyForOtherParticipants');
		// Encrypt generated session key for every user in room and publish to subscription model.
		try {
			const mySub = Subscriptions.state.find((record) => record.rid === this.roomId);
			const decryptedOldGroupKeys = await this.cipher.exportOldKeys(mySub?.oldRoomKeys);
			const { users: roomUsers } = await sdk.rest.get('/v1/e2e.getUsersOfRoomWithoutKey', { rid: this.roomId });
			const users = roomUsers.flatMap((user) => (user.e2e?.public_key ? [{ _id: user._id, publicKey: user.e2e.public_key }] : []));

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

			await sdk.rest.post('/v1/e2e.provideUsersSuggestedGroupKeys', { usersSuggestedGroupKeys });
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
			log.span('encryptOldKeysForParticipant').set('error', error).error('failed to encrypt old keys for participant');
		}
	}

	async encryptGroupKeyForParticipant(publicKey: string) {
		try {
			return await this.cipher.wrapKeyFor(publicKey);
		} catch (error) {
			log.span('encryptGroupKeyForParticipant').set('error', error).error('Error encrypting the group key');
		}
	}

	async encryptFile(file: File) {
		const original = await file.arrayBuffer();

		try {
			const { bytes, name, key, iv, hash } = await encryptFile(original, file.name);
			return { file: new File([bytes], name), key, iv, type: file.type, hash };
		} catch (error) {
			log.span('encryptFile').set('error', error).error('Error encrypting file');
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
			...(failure && { msg: placeholderOf(failure), decryptFailed: true as const }),
		};
	}

	/** `decryptFailed` is set when the key is missing or wrong: `msg` is then the placeholder text, not the message. */
	async decrypt(message: string | EncryptedContent, kind: ContentKind = 'message'): Promise<DecryptedContent & { decryptFailed?: true }> {
		const { content, failure } = await this.cipher.decrypt(message, kind);
		return failure ? { msg: placeholderOf(failure), decryptFailed: true } : content;
	}

	onStateChange(cb: () => void) {
		this.on('STATE_CHANGED', cb);
		return () => this.off('STATE_CHANGED', cb);
	}

	async encryptGroupKeyForParticipantsWaitingForTheKeys(users: { _id: IUser['_id']; public_key: string }[]) {
		if (!this.isReady()) {
			return;
		}

		const mySub = Subscriptions.state.find((record) => record.rid === this.roomId);
		const decryptedOldGroupKeys = await this.cipher.exportOldKeys(mySub?.oldRoomKeys);
		const usersWithKeys = await Promise.all(
			users.map(async (user) => {
				const { _id, public_key } = user;
				const key = await this.encryptGroupKeyForParticipant(public_key);
				if (!key) {
					return;
				}
				const oldKeys = decryptedOldGroupKeys && (await this.encryptOldKeysForParticipant(public_key, decryptedOldGroupKeys));
				return { _id, key, oldKeys: oldKeys || undefined };
			}),
		);

		return usersWithKeys.filter(isTruthy);
	}
}
