import { Base64 } from './base64';
import { Binary } from './binary';
import type { ICodec } from './codec';
import * as Rsa from './crypto/rsa';
import * as Xwing from './crypto/xwing';
import { PrefixedBase64 } from './prefixed';

export type PrivateKeys = {
	rsa?: Rsa.PrivateKey;
	xwing?: Uint8Array<ArrayBuffer>;
};

type WrappingAlgorithm = {
	codec: ICodec<string, [keyID: string, data: Uint8Array<ArrayBuffer>]>;
	encrypt(publicKey: string, data: BufferSource): Promise<Uint8Array<ArrayBuffer>>;
	decrypt(privateKeys: PrivateKeys, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>>;
};

const algorithms = new Map<string, WrappingAlgorithm>([
	[
		Rsa.KEY_TYPE,
		{
			codec: PrefixedBase64,
			encrypt: async (publicKey, data) => Rsa.encrypt(await Rsa.importPublicKey(JSON.parse(publicKey)), data),
			decrypt: async ({ rsa }, data) => {
				if (!rsa) {
					throw new Error('Private key not found');
				}
				return Rsa.decrypt(rsa, data);
			},
		},
	],
	[
		Xwing.KEY_TYPE,
		{
			codec: Xwing.PrefixedKey,
			encrypt: (publicKey, data) => Xwing.encrypt(Base64.decode(publicKey), data),
			decrypt: async ({ xwing }, data) => {
				if (!xwing) {
					throw new Error('Post-quantum private key not found');
				}
				return Xwing.decrypt(xwing, data);
			},
		},
	],
]);

const getAlgorithm = (type: string): WrappingAlgorithm => {
	const algorithm = algorithms.get(type);
	if (!algorithm) {
		throw new Error(`Unknown type of room key: ${type}`);
	}
	return algorithm;
};

const TYPED_KEY = /^([\s\S]*)\.([a-z]+)\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/;

export const getWrappingKeyType = (wrappedKey: string): string => TYPED_KEY.exec(wrappedKey)?.[2] ?? Rsa.KEY_TYPE;

export const getWrappedKeyId = (wrappedKey: string): string => TYPED_KEY.exec(wrappedKey)?.[1] ?? wrappedKey.slice(0, -344);

export const decodeWrappedKey = (wrappedKey: string): [keyID: string, data: Uint8Array<ArrayBuffer>] =>
	getAlgorithm(getWrappingKeyType(wrappedKey)).codec.decode(wrappedKey);

export const wrapRoomKey = async (type: string, publicKey: string, keyID: string, exportedKey: string): Promise<string> => {
	const { codec, encrypt } = getAlgorithm(type);
	return codec.encode([keyID, await encrypt(publicKey, Binary.decode(exportedKey))]);
};

export const unwrapRoomKey = async (wrappedKey: string, privateKeys: PrivateKeys): Promise<string> => {
	const { codec, decrypt } = getAlgorithm(getWrappingKeyType(wrappedKey));
	const [, data] = codec.decode(wrappedKey);
	return Binary.encode((await decrypt(privateKeys, data)).buffer);
};
