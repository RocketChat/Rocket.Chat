import * as Rsa from './crypto/rsa';
import { decodeWrappedKey, getWrappedKeyId, getWrappingKeyType, unwrapRoomKey, wrapRoomKey } from './wrappedRoomKey';

it('gives back the room key to the owner of the RSA key', async () => {
	const { publicKey, privateKey } = await Rsa.generate();

	const wrapped = await wrapRoomKey(Rsa.KEY_TYPE, JSON.stringify(await Rsa.exportPublicKey(publicKey)), 'key-id', 'room key');

	expect(getWrappingKeyType(wrapped)).toBe(Rsa.KEY_TYPE);
	expect(getWrappedKeyId(wrapped)).toBe('key-id');
	await expect(unwrapRoomKey(wrapped, { rsa: privateKey })).resolves.toBe('room key');
});

it('reads the ID and the type of a room key of a type it does not know, and refuses to open it', async () => {
	const wrapped = 'key-id.other.AAAA.BBBB';

	expect(getWrappingKeyType(wrapped)).toBe('other');
	expect(getWrappedKeyId(wrapped)).toBe('key-id');
	expect(() => decodeWrappedKey(wrapped)).toThrow('Unknown type of room key: other');
	await expect(unwrapRoomKey(wrapped, {})).rejects.toThrow('Unknown type of room key: other');
});
