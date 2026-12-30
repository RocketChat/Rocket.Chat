import type { EncryptedContent, IE2EEMessage, IMessage, ISubscription } from '@rocket.chat/core-typings';
import EJSON from 'ejson';

import {
	createRoomKeyID,
	getRoomKeyType,
	getWrappingKeyType,
	isKeyTypeSupported,
	readWrappedKeyId,
	unwrapRoomKey,
	wrapRoomKey,
	type PrivateKeys,
} from './algoRouter';
import { Base64 } from './base64';
import { decodeEncryptedContent } from './content';
import * as Aes from './crypto/aes';
import * as Rsa from './crypto/rsa';
import { randomUUID } from './crypto/shared';
import { applyRemovedFiles, getEncryptedContent, pickContentFields, type ContentKind, type DecryptedContent } from './messageContent';

type WrappedOldKey = NonNullable<ISubscription['oldRoomKeys']>[number];

/** A previous room key as the members exchange it, out of its wrapping. */
export type ExportedOldKey = WrappedOldKey;

export type OldRoomKey = Omit<WrappedOldKey, 'E2EKey'> & { E2EKey: Aes.Key | null };

/**
 * - `malformed`: the content is not in a known format
 * - `missing-key`: the room key is not available yet
 * - `wrong-key`: the available key does not open the content
 */
export type DecryptFailure = 'malformed' | 'missing-key' | 'wrong-key';

export type WithDecryptFailure = { decryptFailure?: DecryptFailure };

export const getDecryptFailure = (message: IMessage): DecryptFailure | undefined => (message as WithDecryptFailure).decryptFailure;

export type DecryptResult = { content: DecryptedContent; failure?: undefined } | { content?: undefined; failure: DecryptFailure };

type EncryptedContentV2 = Extract<EncryptedContent, { algorithm: 'rc.v2.aes-sha2' }>;

type RoomKey = {
	keyID: string;
	key: Aes.Key;
	exportedKey: string;
};

export type RoomCipherOptions = {
	/** Read at each use, because the account can be locked or change. */
	getPrivateKeys: () => PrivateKeys;
	/** The error can quote decrypted content: don't send it to a crash reporter. */
	onError?: (message: string, error: unknown) => void;
};

/** Holds the keys of one room and reads and writes its encrypted messages and uploads. */
export class RoomCipher {
	keyID: string | undefined;

	key: Aes.Key | null = null;

	oldKeys: OldRoomKey[] | undefined;

	/** The room key as the members exchange it. */
	exportedKey: string | undefined;

	constructor(private readonly options: RoomCipherOptions) {}

	get wrappingKeyType(): string {
		return getRoomKeyType(this.keyID ?? '');
	}

	/**
	 * Uses the room key that `E2EKey` or `E2ESuggestedKey` of the user's subscription carries.
	 *
	 * @param roomKeyID the room's `e2eKeyId`, when known
	 * @returns whether the cipher uses the key: not when it can't be opened, or when the room changed its key meanwhile
	 * @throws when the key is malformed
	 */
	async importKey(wrappedKey: string, roomKeyID?: string): Promise<boolean> {
		if (!isKeyTypeSupported(getWrappingKeyType(wrappedKey))) {
			return false;
		}

		const kid = readWrappedKeyId(wrappedKey);

		if (this.keyID === kid && this.key) {
			return true;
		}

		const { keyID, key: replacedKey } = this;

		try {
			const exportedKey = await this.unwrapKey(wrappedKey);
			const key = await Aes.importKey(JSON.parse(exportedKey));

			// The room can change its key meanwhile, and this one must not take the place of the new one.
			const changed = this.keyID !== keyID || this.key !== replacedKey;
			// Another import of this key can have ended first, and it stores the ID of the room.
			const isExpected = this.keyID === kid || (!!roomKeyID && this.keyID === roomKeyID);
			if (changed && !isExpected) {
				return false;
			}

			if (!changed) {
				// A key that replaces another brings its own ID, unless the room gives one.
				this.keyID = roomKeyID || (replacedKey ? kid : keyID || kid) || randomUUID();
			}
			this.exportedKey = exportedKey;
			this.key = key;
			return true;
		} catch (error) {
			this.options.onError?.('Error importing the room key', error);
			return false;
		}
	}

	/** Uses the keys the room had before, which `oldRoomKeys` of the user's subscription carries, to read old messages. */
	async importOldKeys(wrappedKeys: ISubscription['oldRoomKeys']): Promise<void> {
		if (!wrappedKeys?.length) {
			return;
		}

		this.oldKeys = await Promise.all(
			wrappedKeys.map(async (oldKey) => {
				try {
					return { ...oldKey, E2EKey: await Aes.importKey(JSON.parse(await this.unwrapKey(oldKey.E2EKey))) };
				} catch (error) {
					this.options.onError?.(`Error importing the old room key ${oldKey.e2eKeyId}`, error);
					return { ...oldKey, E2EKey: null };
				}
			}),
		);
	}

	/** Replaces the current key with a new one, which the other members don't have yet, and returns its ID. */
	async createKey(wrappingKeyType: string = Rsa.KEY_TYPE): Promise<string> {
		const roomKey = await this.generateKey(createRoomKeyID(wrappingKeyType));
		Object.assign(this, roomKey);
		return roomKey.keyID;
	}

	async generateKey(keyID: string): Promise<RoomKey> {
		const key = await Aes.generate();
		return { keyID, key, exportedKey: JSON.stringify(await Aes.exportJwk(key)) };
	}

	replaceKey(roomKey: RoomKey): void {
		if (this.key && this.keyID && this.keyID !== roomKey.keyID) {
			this.oldKeys = [{ e2eKeyId: this.keyID, ts: new Date(), E2EKey: this.key }, ...(this.oldKeys ?? [])];
		}
		Object.assign(this, roomKey);
	}

	/** Forgets the current key. `nextKeyID` is the ID of the key that replaces it, when known. */
	discardKey(nextKeyID?: string): void {
		this.keyID = nextKeyID;
		this.key = null;
		this.exportedKey = undefined;
	}

	unwrapKey(wrappedKey: string): Promise<string> {
		return unwrapRoomKey(wrappedKey, this.options.getPrivateKeys());
	}

	/** Wraps the current key for the owner of the public key. */
	async wrapKeyFor(publicKey: string, { keyID, exportedKey }: Pick<RoomCipher, 'keyID' | 'exportedKey'> = this): Promise<string> {
		if (!exportedKey || !keyID) {
			throw new Error('No room key to share');
		}

		return wrapRoomKey(getRoomKeyType(keyID), publicKey, keyID, exportedKey);
	}

	/** Opens the previous keys of the user, to share them with another member. Leaves out the ones that can't be opened. */
	async exportOldKeys(wrappedKeys: ISubscription['oldRoomKeys']): Promise<ExportedOldKey[] | undefined> {
		if (!wrappedKeys?.length) {
			return undefined;
		}

		const keys: ExportedOldKey[] = [];
		for (const oldKey of wrappedKeys) {
			try {
				if (oldKey.E2EKey) {
					keys.push({ ...oldKey, E2EKey: await this.unwrapKey(oldKey.E2EKey) });
				}
			} catch (error) {
				this.options.onError?.(`Error exporting the old room key ${oldKey.e2eKeyId}`, error);
			}
		}
		return keys;
	}

	/** Wraps previous keys, from `exportOldKeys`, for the owner of the public key. */
	wrapOldKeysFor(publicKey: string, oldKeys: ExportedOldKey[]): Promise<WrappedOldKey[]> {
		const { wrappingKeyType } = this;
		return Promise.all(
			oldKeys.map(async (oldKey) => ({ ...oldKey, E2EKey: await wrapRoomKey(wrappingKeyType, publicKey, oldKey.e2eKeyId, oldKey.E2EKey) })),
		);
	}

	/** Encrypts the content of a message or upload. */
	async encrypt(content: object): Promise<EncryptedContentV2> {
		const { key, keyID } = this;
		if (!key || !keyID) {
			throw new Error('No room key to encrypt with');
		}

		const { iv, ciphertext } = await Aes.encrypt(
			key,
			new TextEncoder().encode(EJSON.stringify(content as Parameters<typeof EJSON.stringify>[0])),
		);
		return { algorithm: 'rc.v2.aes-sha2', kid: keyID, iv: Base64.encode(iv), ciphertext: Base64.encode(ciphertext) };
	}

	/** Moves the text and attachments of a message to its encrypted content. Every other field stays readable by the server. */
	async encryptMessage<T extends Pick<IMessage, 'msg' | 'attachments'>>({ msg, attachments, ...envelope }: T) {
		return {
			...envelope,
			content: await this.encrypt({ msg, attachments }),
			t: 'e2e',
			e2e: 'pending',
		} satisfies Pick<IE2EEMessage, 't' | 'e2e' | 'content'>;
	}

	async decrypt(encrypted: string | EncryptedContent, kind: ContentKind = 'message'): Promise<DecryptResult> {
		let payload: ReturnType<typeof decodeEncryptedContent>;
		try {
			payload = decodeEncryptedContent(encrypted);
		} catch (error) {
			this.options.onError?.('Malformed encrypted content', error);
			return { failure: 'malformed' };
		}

		const key = this.oldKeys?.find(({ e2eKeyId }) => e2eKeyId === payload.kid)?.E2EKey ?? this.key;
		if (!key) {
			return { failure: 'missing-key' };
		}

		try {
			const decrypted: unknown = EJSON.parse(await Aes.decrypt(key, payload));
			if (typeof decrypted !== 'object' || decrypted === null) {
				return { failure: 'malformed' };
			}

			return { content: pickContentFields(decrypted, kind) };
		} catch (error) {
			this.options.onError?.('Error decrypting content', error);
			return { failure: 'wrong-key' };
		}
	}

	/** Returns the message as received, plus what could be decrypted or the reason it could not. Leaves unencrypted messages as they are. */
	async decryptMessage<T extends IMessage>(message: T): Promise<{ message: T; failure?: DecryptFailure }> {
		if (message.t !== 'e2e') {
			return { message };
		}

		const encrypted = getEncryptedContent(message);
		// Old clients wrote the encrypted content in `msg`.
		if (!encrypted && !message.msg) {
			return { message };
		}

		const { content, failure } = await this.decrypt(encrypted ?? message.msg);
		if (failure) {
			return { message, failure };
		}

		if (!encrypted) {
			return { message: { ...message, msg: content.msg ?? message.msg } };
		}

		const decrypted = { ...message, ...content };
		if (content.attachments) {
			decrypted.attachments = applyRemovedFiles(content.attachments, message.attachments, decrypted.file?._id);
		}
		return { message: decrypted };
	}
}
