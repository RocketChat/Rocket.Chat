import { ml_kem768_x25519 } from '@noble/post-quantum/hybrid.js';

import { Base64 } from '../base64';
import type { ICodec } from '../codec';
import { decryptBuffer, encryptBuffer, getRandomValues, importRaw } from './shared';

export const KEY_TYPE = 'xwing';

const CIPHERTEXT_LENGTH = 1120;
const IV_LENGTH = 12;

export const generate = () => ml_kem768_x25519.keygen();

const importWrappingKey = (sharedSecret: Uint8Array<ArrayBuffer>) =>
	importRaw(sharedSecret, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

export const encrypt = async (publicKey: Uint8Array, data: BufferSource): Promise<Uint8Array<ArrayBuffer>> => {
	const { cipherText, sharedSecret } = ml_kem768_x25519.encapsulate(publicKey);
	const iv = getRandomValues(new Uint8Array(IV_LENGTH));
	const encrypted = new Uint8Array(await encryptBuffer(await importWrappingKey(sharedSecret), { name: 'AES-GCM', iv }, data));

	const wrapped = new Uint8Array(CIPHERTEXT_LENGTH + IV_LENGTH + encrypted.length);
	wrapped.set(cipherText);
	wrapped.set(iv, CIPHERTEXT_LENGTH);
	wrapped.set(encrypted, CIPHERTEXT_LENGTH + IV_LENGTH);
	return wrapped;
};

export const decrypt = async (secretKey: Uint8Array, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => {
	const sharedSecret = ml_kem768_x25519.decapsulate(data.subarray(0, CIPHERTEXT_LENGTH), secretKey);
	const iv = data.subarray(CIPHERTEXT_LENGTH, CIPHERTEXT_LENGTH + IV_LENGTH);
	const encrypted = data.subarray(CIPHERTEXT_LENGTH + IV_LENGTH);

	return new Uint8Array(await decryptBuffer(await importWrappingKey(sharedSecret), { name: 'AES-GCM', iv }, encrypted));
};

const PREFIXED_KEY = new RegExp(`^(.*)\\.${KEY_TYPE}\\.([A-Za-z0-9+/=]+)\\.([A-Za-z0-9+/=]+)$`, 's');

export const PrefixedKey: ICodec<string, [prefix: string, data: Uint8Array<ArrayBuffer>]> = {
	decode: (input) => {
		const [, prefix, encryptedKey, cipherText] = PREFIXED_KEY.exec(input) ?? [];
		if (prefix === undefined) {
			throw new RangeError('Invalid input format.');
		}

		return [prefix, new Uint8Array([...Base64.decode(cipherText), ...Base64.decode(encryptedKey)])];
	},
	encode: ([prefix, data]) =>
		[prefix, KEY_TYPE, Base64.encode(data.subarray(CIPHERTEXT_LENGTH)), Base64.encode(data.subarray(0, CIPHERTEXT_LENGTH))].join('.'),
};
