import { Base64 } from '@rocket.chat/base64';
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
import { isEncryptedMessageContent, isFileAttachment, isRemovedFileAttachment } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import { isTruthy } from '@rocket.chat/tools';
import type { Optional } from '@tanstack/react-query';
import EJSON from 'ejson';

import { RoomSettingsEnum } from '../../../definition/IRoomTypeConfig';
import { t } from '../../../lib/i18n';
import { Messages, Rooms, Subscriptions } from '../../stores';
import { roomCoordinator } from '../rooms/roomCoordinator';
import { sdk } from '../SDKClient';
import { Binary } from './binary';
import { decodeEncryptedContent } from './content';
import * as Aes from './crypto/aes';
import * as Rsa from './crypto/rsa';
import type { E2ERoomState } from './E2ERoomState';
import { encryptAESCTR, generateAESCTRKey, sha256HashFromArrayBuffer, createSha256HashFromText } from './helper';
import { createLogger } from './logger';
import { PrefixedBase64 } from './prefixed';
import { e2e } from './rocketchat.e2e';

const log = createLogger('E2E:Room');

const isPlainObject = (value: unknown): boolean => typeof value === 'object' && value !== null && !Array.isArray(value);

// The sender controls the decrypted payload, so only the fields the client encrypts, with the expected shape, may reach the record.
const CONTENT_FIELDS = {
	message: {
		msg: (value) => typeof value === 'string',
		attachments: Array.isArray,
		files: Array.isArray,
		file: isPlainObject,
	},
	upload: {
		type: (value) => typeof value === 'string',
		typeGroup: (value) => typeof value === 'string',
		name: (value) => typeof value === 'string',
		encryption: isPlainObject,
		hashes: isPlainObject,
	},
} satisfies Record<string, Record<string, (value: unknown) => boolean>>;

type ContentKind = keyof typeof CONTENT_FIELDS;

const KEY_ID = Symbol('keyID');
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

	[KEY_ID]: string;

	userId: string;

	roomId: string;

	typeOfRoom: string;

	roomKeyId: string | undefined;

	groupSessionKey: Aes.Key | null = null;

	oldKeys: { E2EKey: Aes.Key | null; ts: Date; e2eKeyId: string }[] | undefined;

	sessionKeyExportedString: string | undefined;

	sessionKeyExported: Aes.Jwk | undefined;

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
		return !!this.groupSessionKey;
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
		return this[KEY_ID];
	}

	set keyID(keyID) {
		this[KEY_ID] = keyID;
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
		const span = log.span('decryptOldRoomKeys');
		const sub = Subscriptions.state.find((record) => record.rid === this.roomId);

		if (!sub?.oldRoomKeys || sub?.oldRoomKeys.length === 0) {
			span.info('Nothing to do');
			return;
		}

		const keys = [];
		for (const key of sub.oldRoomKeys) {
			try {
				const k = await this.decryptSessionKey(key.E2EKey);
				keys.push({
					...key,
					E2EKey: k,
				});
			} catch (error) {
				span.error(
					`Cannot decrypt old room key with id ${key.e2eKeyId}. This is likely because user private key changed or is missing. Skipping`,
					error,
				);
				keys.push({ ...key, E2EKey: null });
			}
		}

		this.oldKeys = keys;
	}

	async exportOldRoomKeys(oldKeys: ISubscription['oldRoomKeys']) {
		const span = log.span('exportOldRoomKeys').set('oldKeys', oldKeys);
		if (!oldKeys || oldKeys.length === 0) {
			span.info('Nothing to do');
			return;
		}

		const keys = [];
		for (const key of oldKeys) {
			try {
				if (!key.E2EKey) {
					continue;
				}

				const k = await this.exportSessionKey(key.E2EKey);
				keys.push({
					...key,
					E2EKey: k,
				});
			} catch (e) {
				span.set('error', e);
				span.error(
					`Cannot decrypt old room key with id ${key.e2eKeyId}. This is likely because user private key changed or is missing. Skipping.`,
				);
			}
		}

		span.info(`Done: ${keys.length} keys exported`);
		return keys;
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

	async decryptSessionKey(key: string) {
		return Aes.importKey(JSON.parse(await this.exportSessionKey(key)));
	}

	async exportSessionKey(key: string) {
		const span = log.span('exportSessionKey');
		const [prefix, decodedKey] = PrefixedBase64.decode(key);

		span.set('prefix', prefix);

		if (!e2e.privateKey) {
			span.error('Private key not found');
			throw new Error('Private key not found');
		}

		const decryptedKey = await Rsa.decrypt(e2e.privateKey, decodedKey);
		span.info('Key decrypted');
		return Binary.encode(decryptedKey.buffer);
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

	async importGroupKey(groupKey: string) {
		const span = log.span('importGroupKey');
		const [kid, decodedKey] = PrefixedBase64.decode(groupKey);

		span.set('kid', kid);

		if (this.keyID === kid && this.groupSessionKey) {
			span.info('Key already imported');
			return true;
		}

		const { keyID, groupSessionKey: replacedKey } = this;
		let exportedKey: string;

		// Decrypt obtained encrypted session key
		try {
			if (!e2e.privateKey) {
				throw new Error('Private key not found');
			}
			const decryptedKey = await Rsa.decrypt(e2e.privateKey, decodedKey);
			exportedKey = Binary.encode(decryptedKey.buffer);
		} catch (error) {
			span.set('error', error).error('Error decrypting group key');
			return false;
		}

		// Import session key for use.
		try {
			const key = await Aes.importKey(JSON.parse(exportedKey));

			// The room can change its key meanwhile, and this one must not take the place of the new one.
			const changed = this.keyID !== keyID || this.groupSessionKey !== replacedKey;
			// Another import of this key can have ended first, and it stores the ID of the room.
			const isExpected = this.keyID === kid || (!!this.roomKeyId && this.keyID === this.roomKeyId);
			if (changed && !isExpected) {
				span.info('The room key changed while this one was being opened');
				return false;
			}

			// A new room starts without a key ID, and must not store `undefined` as its ID.
			this.keyID = this.keyID || this.currentRoomKeyId || kid || crypto.randomUUID();
			this.sessionKeyExportedString = exportedKey;
			this.groupSessionKey = key;
			span.info('Group key imported');
		} catch (error) {
			span.set('error', error).error('Error importing group key');
			return false;
		}

		return true;
	}

	async createNewGroupKey() {
		const key = await Aes.generate();
		const exportedKey = JSON.stringify(await Aes.exportJwk(key));
		this.keyID = crypto.randomUUID();
		this.sessionKeyExportedString = exportedKey;
		this.groupSessionKey = key;
	}

	private discardGroupKey() {
		this.groupSessionKey = null;
		this.sessionKeyExportedString = undefined;
		this.keyID = undefined as unknown as string;
	}

	async createGroupKey(): Promise<boolean> {
		const span = log.span('createGroupKey');
		await this.createNewGroupKey();

		try {
			await sdk.rest.post('/v1/e2e.setRoomKeyID', { rid: this.roomId, keyID: this.keyID });
		} catch (error) {
			if (error instanceof Response && (await isRoomKeyAlreadyExistsError(error))) {
				span.info('Room key already established by another member; discarding local key');
				this.discardGroupKey();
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
			await this.createNewGroupKey();

			const e2eNewKeys = { e2eKeyId: this.keyID, e2eKey: await this.encryptGroupKeyForParticipant(e2e.publicKey) };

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
		this.keyID = keyID;
		this.groupSessionKey = null;
		this.sessionKeyExportedString = undefined;
		this.sessionKeyExported = undefined;
		this.oldKeys = undefined;
	}

	async encryptKeyForOtherParticipants() {
		const span = log.span('encryptKeyForOtherParticipants');
		// Encrypt generated session key for every user in room and publish to subscription model.
		try {
			const mySub = Subscriptions.state.find((record) => record.rid === this.roomId);
			const decryptedOldGroupKeys = await this.exportOldRoomKeys(mySub?.oldRoomKeys);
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

	async encryptOldKeysForParticipant(publicKey: string, oldRoomKeys: { E2EKey: string; e2eKeyId: string; ts: Date }[]) {
		const span = log.span('encryptOldKeysForParticipant');
		if (!oldRoomKeys || oldRoomKeys.length === 0) {
			span.info('Nothing to do');
			return;
		}

		let userKey;

		try {
			userKey = await Rsa.importPublicKey(JSON.parse(publicKey));
		} catch (error) {
			return span.set('error', error).error('Error importing user key');
		}

		try {
			const keys = [];
			for (const oldRoomKey of oldRoomKeys) {
				if (!oldRoomKey.E2EKey) {
					continue;
				}
				const encryptedKey = await Rsa.encrypt(userKey, Binary.decode(oldRoomKey.E2EKey));
				const encryptedKeyToString = PrefixedBase64.encode([oldRoomKey.e2eKeyId, encryptedKey]);

				keys.push({ ...oldRoomKey, E2EKey: encryptedKeyToString });
			}
			return keys;
		} catch (error) {
			return span.set('error', error).error('failed to encrypt old keys for participant');
		}
	}

	async encryptGroupKeyForParticipant(publicKey: string) {
		const span = log.span('encryptGroupKeyForParticipant');
		let userKey;
		try {
			userKey = await Rsa.importPublicKey(JSON.parse(publicKey));
		} catch (error) {
			return span.set('error', error).error('Error importing user key');
		}

		const { keyID, sessionKeyExportedString } = this;
		if (sessionKeyExportedString === undefined) {
			return span.error('No group key to encrypt');
		}

		// Encrypt session key for this user with his/her public key
		try {
			const encryptedUserKey = await Rsa.encrypt(userKey, Binary.decode(sessionKeyExportedString));
			const encryptedUserKeyToString = PrefixedBase64.encode([keyID, encryptedUserKey]);
			span.info('Group key encrypted for participant');
			return encryptedUserKeyToString;
		} catch (error) {
			return span.error('Error encrypting user key', error);
		}
	}

	// Encrypts files before upload. I/O is in arraybuffers.
	async encryptFile(file: File) {
		const span = log.span('encryptFile');

		const fileArrayBuffer = await file.arrayBuffer();

		const hash = await sha256HashFromArrayBuffer(fileArrayBuffer);

		const vector = crypto.getRandomValues(new Uint8Array(16));
		const key = await generateAESCTRKey();
		let result;
		try {
			result = await encryptAESCTR(vector, key, fileArrayBuffer);
		} catch (error) {
			return span.set('error', error).error('Error encrypting group key');
		}

		const exportedKey = await window.crypto.subtle.exportKey('jwk', key);

		const fileName = await createSha256HashFromText(file.name);

		const encryptedFile = new File([result], fileName);

		return {
			file: encryptedFile,
			key: exportedKey,
			iv: Base64.encode(vector),
			type: file.type,
			hash,
		};
	}

	// Encrypts messages
	async encryptText(data: Uint8Array<ArrayBuffer>) {
		const span = log.span('encryptText');

		try {
			const { keyID, groupSessionKey } = this;
			if (!groupSessionKey) {
				throw new Error('No group session key found.');
			}

			const { iv, ciphertext } = await Aes.encrypt(groupSessionKey, data);
			const encryptedData = {
				kid: keyID,
				iv: Base64.encode(iv),
				ciphertext: Base64.encode(ciphertext),
			};
			span.info('message encrypted');
			return encryptedData;
		} catch (error) {
			span.error('Error encrypting message', error);
			throw error;
		}
	}

	// Helper function for encryption of content
	async encryptMessageContent(
		contentToBeEncrypted: Pick<IMessage, 'attachments' | 'files' | 'file'> & Optional<Pick<IMessage, 'msg'>, 'msg'>,
	) {
		const data = new TextEncoder().encode(EJSON.stringify(contentToBeEncrypted));

		return {
			algorithm: 'rc.v2.aes-sha2',
			...(await this.encryptText(data)),
		} as const;
	}

	// Helper function for encryption of content
	async encryptMessage(message: AtLeast<IMessage, '_id' | 'rid' | 'msg'>): Promise<IE2EEMessage> {
		const { msg, attachments, ...rest } = message;

		const content = await this.encryptMessageContent({ msg, attachments });

		// E2EMessages remove the `msg` property. It's stored in `content` instead.
		// Making the property optional can open a small can of worms, but just ignoring it in here should be fine ;)
		return {
			...rest,
			content,
			t: 'e2e' as const,
			e2e: 'pending' as const,
		} as IE2EEMessage;
	}

	async decryptContent<T extends EncryptedMessageContent>(data: T) {
		const content = await this.decrypt(data.content, 'upload');
		Object.assign(data, content);
		return data;
	}

	async decryptMessageContent(message: IE2EEMessage): Promise<IE2EEMessage> {
		const { attachments } = message;
		const deletedAttachments = attachments?.filter((att) => isRemovedFileAttachment(att)) || [];
		const deletedAllAttachment = deletedAttachments.find((att) => !att.fileId);

		const content = await this.decrypt(message.content);
		Object.assign(message, content);

		// If the encrypted message had deleted files and the decrypted message has files, compare both lists to remove from the final result any file that was flagged as deleted
		if (!deletedAttachments.length || !message.attachments?.length || !content.attachments?.length) {
			return message;
		}

		message.attachments = message.attachments.map((att) => {
			if (!isFileAttachment(att)) {
				return att;
			}

			if (deletedAllAttachment) {
				return deletedAllAttachment;
			}

			const fileId = att.fileId || message.file?._id;
			if (!fileId) {
				return att;
			}

			for (const removedAttachment of deletedAttachments) {
				if (removedAttachment.fileId === fileId) {
					return removedAttachment;
				}
			}

			return att;
		});

		return message;
	}

	// Decrypt messages
	async decryptMessage(message: IMessage | IE2EEMessage): Promise<IE2EEMessage | IMessage> {
		if (message.t !== 'e2e' || message.e2e === 'done') {
			return message;
		}

		if (isEncryptedMessageContent(message)) {
			return {
				...(await this.decryptMessageContent({ ...message })),
				e2e: 'done' as const,
			};
		}

		if (!message.msg) {
			return {
				...message,
				e2e: 'done' as const,
			};
		}

		// TODO(@cardoso): review backward compatibility
		const data = await this.decrypt(message.msg);

		return {
			...message,
			msg: typeof data.msg === 'string' ? data.msg : message.msg,
			e2e: 'done' as const,
			...(data.decryptFailed && { decryptFailed: true as const }),
		};
	}

	/** `decryptFailed` is set when the key is missing or wrong: `msg` is then the placeholder text, not the message. */
	async decrypt(
		message: string | EncryptedContent,
		kind: ContentKind = 'message',
	): Promise<Record<string, unknown> & Pick<Partial<IMessage>, 'attachments' | 'files' | 'file' | 'msg'> & { decryptFailed?: true }> {
		const span = log.span('decrypt').set('rid', this.roomId);
		let payload: ReturnType<typeof decodeEncryptedContent>;
		try {
			payload = decodeEncryptedContent(message);
		} catch (error) {
			span.set('error', error).error('Malformed encrypted content');
			return { msg: t('E2E_indecipherable'), decryptFailed: true };
		}
		span.set('payload', payload);
		const { kid, iv, ciphertext } = payload;

		const key = this.retrieveDecryptionKey(kid);

		if (!key) {
			span.error('No decryption key found.');
			return { msg: t('E2E_indecipherable'), decryptFailed: true };
		}
		span.set('algorithm', key.algorithm.name);
		span.set('extractable', key.extractable);
		span.set('type', key.type);
		span.set('usages', key.usages.toString());
		try {
			const result = await Aes.decrypt(key, { iv, ciphertext });
			const parsed: unknown = EJSON.parse(result);
			if (typeof parsed !== 'object' || parsed === null) {
				span.error('Decrypted message is not an object');
				return { msg: t('E2E_indecipherable'), decryptFailed: true };
			}

			const payload: Record<string, unknown> = { ...parsed };
			if (kind === 'message' && typeof payload.text === 'string' && !('msg' in payload)) {
				payload.msg = payload.text;
			}

			const content: Record<string, unknown> = {};
			for (const [field, isValid] of Object.entries<(value: unknown) => boolean>(CONTENT_FIELDS[kind])) {
				if (isValid(payload[field])) {
					content[field] = payload[field];
				}
			}

			return content;
		} catch (error) {
			span.set('error', error).error('Error decrypting message');
			return { msg: t('E2E_Key_Error'), decryptFailed: true };
		}
	}

	private retrieveDecryptionKey(kid: string): Aes.Key | null {
		const oldRoomKey = this.oldKeys?.find((key) => key.e2eKeyId === kid);
		return oldRoomKey?.E2EKey ?? this.groupSessionKey;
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
		const decryptedOldGroupKeys = await this.exportOldRoomKeys(mySub?.oldRoomKeys);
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
