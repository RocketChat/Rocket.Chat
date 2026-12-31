import { mlkem1024 } from '../../__vectors__/vectors.json';
import {
	getSupportedKeyTypes,
	getWrappedKeyId,
	getWrappingKeyType,
	isKeyTypeSupported,
	keyAlgorithms,
	readWrappedKeyId,
	unwrapRoomKey,
	wrapRoomKey,
} from './algoRouter';
import { createKemAlgorithm } from './crypto/mlkem1024';
import * as Rsa from './crypto/rsa';
import { setCrypto } from './provider';

it('gives back the room key to the owner of the RSA key', async () => {
	const { publicKey, privateKey } = await Rsa.generate();

	const wrapped = await wrapRoomKey(Rsa.KEY_TYPE, JSON.stringify(await Rsa.exportPublicKey(publicKey)), 'key-id', 'room key');

	expect(getWrappingKeyType(wrapped)).toBe(Rsa.KEY_TYPE);
	expect(getWrappedKeyId(wrapped)).toBe('key-id');
	await expect(unwrapRoomKey(wrapped, { rsa: privateKey })).resolves.toBe('room key');
});

it('opens the fixed example built from the native ML-KEM-1024 of Node.js', async () => {
	expect(readWrappedKeyId(mlkem1024.prefixed)).toBe(mlkem1024.keyId);
	await expect(unwrapRoomKey(mlkem1024.prefixed, { keys: [{ type: 'mlkem1024', private_key: mlkem1024.secretKey }] })).resolves.toBe(
		mlkem1024.plaintext,
	);
});

it('reads the ID and the type of a room key of a type it does not know, and refuses to open it', async () => {
	const wrapped = 'key-id.other1.AAAA.BBBB';

	expect(getWrappingKeyType(wrapped)).toBe('other1');
	expect(getWrappedKeyId(wrapped)).toBe('key-id');
	expect(isKeyTypeSupported('other1')).toBe(false);
	expect(() => readWrappedKeyId(wrapped)).toThrow('Unknown type of room key: other1');
	await expect(unwrapRoomKey(wrapped, {})).rejects.toThrow('Unknown type of room key: other1');
});

it('uses RSA for new room keys when the device has no native ML-KEM', () => {
	setCrypto({ ...crypto, subtle: {} as SubtleCrypto });

	expect(isKeyTypeSupported('mlkem1024')).toBe(false);
	expect(getSupportedKeyTypes()).toEqual([Rsa.KEY_TYPE]);

	setCrypto(undefined);
	expect(getSupportedKeyTypes()).toEqual(['mlkem1024', Rsa.KEY_TYPE]);
});

describe('with one more algorithm in the list', () => {
	const type = 'other1024';
	const algorithm = createKemAlgorithm(type, 'ML-KEM-1024');

	beforeAll(() => keyAlgorithms.set(type, algorithm));
	afterAll(() => keyAlgorithms.delete(type));

	it('gives back the room key only to the owner of a key of that type', async () => {
		const { public_key, private_key } = { public_key: '', private_key: '', ...(await algorithm.generateUserKey?.()) };

		const wrapped = await wrapRoomKey(type, public_key, 'key-id', 'room key');

		expect(getWrappingKeyType(wrapped)).toBe(type);
		expect(readWrappedKeyId(wrapped)).toBe('key-id');
		await expect(unwrapRoomKey(wrapped, { keys: [{ type, private_key }] })).resolves.toBe('room key');
		await expect(unwrapRoomKey(wrapped, { keys: [{ type: 'mlkem1024', private_key: mlkem1024.secretKey }] })).rejects.toThrow(
			'Private key not found',
		);
	});
});
