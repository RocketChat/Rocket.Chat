import type { IUserE2EKey } from '@rocket.chat/core-typings';

import { Binary } from './binary';
import { mlkem1024 } from './crypto/mlkem1024';
import { rsa, type PrivateKey as RsaPrivateKey } from './crypto/rsa';
import { randomUUID } from './crypto/shared';
import { parseTypedKey } from './prefixed';

export type PrivateKeys = {
	rsa?: RsaPrivateKey;
	keys?: Pick<IUserE2EKey, 'type' | 'private_key'>[];
};

export type KeyAlgorithm = {
	type: string;
	isSupported(): boolean;
	generateUserKey?(): Promise<Pick<IUserE2EKey, 'public_key' | 'private_key'>>;
	getKeyID(wrappedKey: string): string;
	wrap(publicKey: string, keyID: string, data: BufferSource): Promise<string>;
	unwrap(privateKeys: PrivateKeys, wrappedKey: string): Promise<Uint8Array<ArrayBuffer>>;
};

export const keyAlgorithms = new Map<string, KeyAlgorithm>([
	[rsa.type, rsa],
	[mlkem1024.type, mlkem1024],
]);

const getAlgorithm = (type: string): KeyAlgorithm => {
	const algorithm = keyAlgorithms.get(type);
	if (!algorithm) {
		throw new Error(`Unknown type of room key: ${type}`);
	}
	return algorithm;
};

export const isKeyTypeSupported = (type: string): boolean => keyAlgorithms.get(type)?.isSupported() ?? false;

/** The newest first. */
export const getSupportedKeyTypes = (): string[] => [...keyAlgorithms.keys()].filter(isKeyTypeSupported).reverse();

export const createRoomKeyID = (type: string): string => (type === rsa.type ? randomUUID() : `${type}.${randomUUID()}`);

export const getRoomKeyType = (roomKeyID: string): string => (roomKeyID.includes('.') ? roomKeyID.split('.')[0] : rsa.type);

export const getWrappingKeyType = (wrappedKey: string): string => parseTypedKey(wrappedKey)?.type ?? rsa.type;

export const getWrappedKeyId = (wrappedKey: string): string => parseTypedKey(wrappedKey)?.keyID ?? wrappedKey.slice(0, -344);

export const readWrappedKeyId = (wrappedKey: string): string => getAlgorithm(getWrappingKeyType(wrappedKey)).getKeyID(wrappedKey);

export const wrapRoomKey = (type: string, publicKey: string, keyID: string, exportedKey: string): Promise<string> =>
	getAlgorithm(type).wrap(publicKey, keyID, Binary.decode(exportedKey));

export const unwrapRoomKey = async (wrappedKey: string, privateKeys: PrivateKeys): Promise<string> =>
	Binary.encode((await getAlgorithm(getWrappingKeyType(wrappedKey)).unwrap(privateKeys, wrappedKey)).buffer);
