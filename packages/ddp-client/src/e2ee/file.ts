import { Base64 } from './base64.js';
import { createSha256HashFromText, encryptAESCTR, generateAESCTRKey, sha256HashFromArrayBuffer } from './helper.js';
import { getCrypto } from './provider.js';

export type FileKey = { key: JsonWebKey; iv: string };

export type EncryptedFile = FileKey & {
	bytes: ArrayBuffer;
	/** What the server stores the file as, so that it does not learn the real name. */
	name: string;
	/** SHA-256 of the original bytes. */
	hash: string;
};

/** Encrypts a file with a key of its own, which goes in the encrypted content of the message. */
export const encryptFile = async (bytes: ArrayBuffer, name: string): Promise<EncryptedFile> => {
	const iv = getCrypto().getRandomValues(new Uint8Array(16));
	const key = await generateAESCTRKey();

	return {
		bytes: await encryptAESCTR(iv, key, bytes),
		name: await createSha256HashFromText(name),
		hash: await sha256HashFromArrayBuffer(bytes),
		key: await getCrypto().subtle.exportKey('jwk', key),
		iv: Base64.encode(iv),
	};
};

/**
 * The encryption does not detect changed bytes, so `hash` is `undefined` only when the message does not have it.
 *
 * @throws when the decrypted bytes don't match the `hash`
 */
export const decryptFile = async (bytes: ArrayBuffer, { key, iv, hash }: FileKey & { hash: string | undefined }): Promise<ArrayBuffer> => {
	const { subtle } = getCrypto();
	const imported = await subtle.importKey('jwk', key, { name: 'AES-CTR' }, false, ['decrypt']);
	const decrypted = await subtle.decrypt({ name: 'AES-CTR', counter: Base64.decode(iv), length: 64 }, imported, bytes);
	if (hash && (await sha256HashFromArrayBuffer(decrypted)) !== hash) {
		throw new Error('The file does not match its hash');
	}
	return decrypted;
};
