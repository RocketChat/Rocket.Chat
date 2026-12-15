import { generateKeyPair, exportKey, type IKeyPair, encryptBuffer, decryptBuffer } from './shared';

export type ModulusLength = 2048 | 4096;

export type KeyPair = IKeyPair<
	{
		readonly name: 'RSA-OAEP';
		readonly modulusLength: number;
		readonly publicExponent: Uint8Array<ArrayBuffer>;
		readonly hash: {
			readonly name: 'SHA-256';
		};
	},
	true,
	['encrypt', 'decrypt']
>;

export type PublicKey = KeyPair['publicKey'];

export type PrivateKey = KeyPair['privateKey'];

export const generate = async (modulusLength: ModulusLength = 2048): Promise<KeyPair> => {
	const keyPair = await generateKeyPair(
		{
			name: 'RSA-OAEP',
			modulusLength,
			publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
			hash: { name: 'SHA-256' },
		},
		true,
		['encrypt', 'decrypt'],
	);

	return keyPair;
};

type Base64Url = string;

export interface IPublicJwk {
	kty: 'RSA';
	alg: 'RSA-OAEP-256';
	e: 'AQAB';
	ext: true;
	key_ops: ['encrypt'];
	n: Base64Url;
}

export interface IPrivateJwk {
	kty: 'RSA';
	alg: 'RSA-OAEP-256';
	e: 'AQAB';
	ext: true;
	d: Base64Url;
	dp: Base64Url;
	dq: Base64Url;
	key_ops: ['decrypt'];
	n: Base64Url;
	p: Base64Url;
	q: Base64Url;
	qi: Base64Url;
}

export const exportPublicKey = async (key: PublicKey): Promise<IPublicJwk> => {
	const jwk = await exportKey('jwk', key);
	return jwk as IPublicJwk;
};

export const exportPrivateKey = async (key: PrivateKey): Promise<IPrivateJwk> => {
	const jwk = await exportKey('jwk', key);
	return jwk as IPrivateJwk;
};

const importAlgorithm = { name: 'RSA-OAEP', hash: 'SHA-256' };

export const importPrivateKey = async (keyData: IPrivateJwk): Promise<PrivateKey> =>
	(await crypto.subtle.importKey('jwk', keyData, importAlgorithm, true, ['decrypt'])) as PrivateKey;

export const importPublicKey = async (keyData: IPublicJwk): Promise<PublicKey> =>
	(await crypto.subtle.importKey('jwk', keyData, importAlgorithm, true, ['encrypt'])) as PublicKey;

export const encrypt = async (key: PublicKey, data: BufferSource, label = new Uint8Array(0)): Promise<Uint8Array<ArrayBuffer>> => {
	const encrypted = await encryptBuffer(key, { name: key.algorithm.name, label }, data);
	return new Uint8Array(encrypted);
};

export const decrypt = async (key: PrivateKey, data: BufferSource, label = new Uint8Array(0)): Promise<Uint8Array<ArrayBuffer>> => {
	const decrypted = await decryptBuffer(key, { name: key.algorithm.name, label }, data);
	return new Uint8Array(decrypted);
};
