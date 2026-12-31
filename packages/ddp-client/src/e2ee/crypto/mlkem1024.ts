import type { KeyAlgorithm } from '../algoRouter';
import { Base64 } from '../base64';
import { parseTypedKey } from '../prefixed';
import { getCrypto } from '../provider';
import { decryptBuffer, encryptBuffer, getRandomValues, importRaw } from './shared';

type KemKeyFormat = 'raw-public' | 'raw-seed';
type KemKeyUsage = 'encapsulateBits' | 'decapsulateBits';

type KemSubtle = {
	generateKey(algorithm: string, extractable: true, usages: KemKeyUsage[]): Promise<CryptoKeyPair>;
	importKey(format: KemKeyFormat, data: BufferSource, algorithm: string, extractable: false, usages: KemKeyUsage[]): Promise<CryptoKey>;
	exportKey(format: KemKeyFormat, key: CryptoKey): Promise<ArrayBuffer>;
	encapsulateBits(algorithm: string, publicKey: CryptoKey): Promise<{ sharedKey: ArrayBuffer; ciphertext: ArrayBuffer }>;
	decapsulateBits(algorithm: string, privateKey: CryptoKey, ciphertext: BufferSource): Promise<ArrayBuffer>;
};

const IV_LENGTH = 12;

const isKemSubtle = (subtle: object): subtle is KemSubtle => 'encapsulateBits' in subtle;

const getSubtle = (): KemSubtle => {
	const { subtle } = getCrypto();
	if (!isKemSubtle(subtle)) {
		throw new Error('This device does not support ML-KEM');
	}
	return subtle;
};

const importWrappingKey = (sharedKey: ArrayBuffer) => importRaw(sharedKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

export const createKemAlgorithm = (type: string, name: string): KeyAlgorithm => {
	const parse = (wrappedKey: string) => {
		const typedKey = parseTypedKey(wrappedKey);
		if (typedKey?.type !== type) {
			throw new RangeError('Invalid input format.');
		}
		return { keyID: typedKey.keyID, encrypted: Base64.decode(typedKey.encrypted), cipherText: Base64.decode(typedKey.cipherText) };
	};

	return {
		type,
		isSupported: () => isKemSubtle(getCrypto().subtle),
		generateUserKey: async () => {
			const subtle = getSubtle();
			const { publicKey, privateKey } = await subtle.generateKey(name, true, ['encapsulateBits', 'decapsulateBits']);
			return {
				public_key: Base64.encode(new Uint8Array(await subtle.exportKey('raw-public', publicKey))),
				private_key: Base64.encode(new Uint8Array(await subtle.exportKey('raw-seed', privateKey))),
			};
		},
		getKeyID: (wrappedKey) => parse(wrappedKey).keyID,
		wrap: async (publicKey, keyID, data) => {
			const subtle = getSubtle();
			const key = await subtle.importKey('raw-public', Base64.decode(publicKey), name, false, ['encapsulateBits']);
			const { sharedKey, ciphertext } = await subtle.encapsulateBits(name, key);
			const iv = getRandomValues(new Uint8Array(IV_LENGTH));
			const encrypted = await encryptBuffer(await importWrappingKey(sharedKey), { name: 'AES-GCM', iv }, data);
			return [
				keyID,
				type,
				Base64.encode(new Uint8Array([...iv, ...new Uint8Array(encrypted)])),
				Base64.encode(new Uint8Array(ciphertext)),
			].join('.');
		},
		unwrap: async ({ keys }, wrappedKey) => {
			const privateKey = keys?.find((key) => key.type === type)?.private_key;
			if (!privateKey) {
				throw new Error(`Private key not found: ${type}`);
			}
			const { encrypted, cipherText } = parse(wrappedKey);
			const subtle = getSubtle();
			const key = await subtle.importKey('raw-seed', Base64.decode(privateKey), name, false, ['decapsulateBits']);
			const wrappingKey = await importWrappingKey(await subtle.decapsulateBits(name, key, cipherText));
			const iv = encrypted.subarray(0, IV_LENGTH);
			return new Uint8Array(await decryptBuffer(wrappingKey, { name: 'AES-GCM', iv }, encrypted.subarray(IV_LENGTH)));
		},
	};
};

export const mlkem1024 = createKemAlgorithm('mlkem1024', 'ML-KEM-1024');
