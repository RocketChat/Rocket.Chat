import { Keychain } from '../keychain';
import { PrefixedBase64 } from '../prefixed';
import * as RoomKeyWrap from './roomKeyWrap';
import * as Rsa from './rsa';

const roomId = 'room-one';
const kid = 'key-one';
const roomKey = new TextEncoder().encode(JSON.stringify({ kty: 'oct', k: 'x'.repeat(43), alg: 'A256GCM' }));

describe('room key wrapping', () => {
	it('interoperates with legacy RSA-2048 wraps in both directions by default', async () => {
		const { publicKey, privateKey } = await RoomKeyWrap.generate();
		const [recipient, legacyRecipient] = await Promise.all([
			RoomKeyWrap.importPublicKey(publicKey),
			Rsa.importPrivateKey(JSON.parse(privateKey)),
		]);

		const wrapped = await RoomKeyWrap.wrap(recipient, roomId, kid, roomKey.buffer);
		const [legacyKid, ciphertext] = PrefixedBase64.decode(wrapped);
		expect(legacyKid).toBe(kid);
		expect(legacyRecipient.algorithm.modulusLength).toBe(2048);
		await expect(Rsa.decrypt(legacyRecipient, ciphertext)).resolves.toEqual(roomKey);

		const legacyPublicKey = await Rsa.importPublicKey(JSON.parse(publicKey));
		const legacyWrapped = PrefixedBase64.encode([kid, await Rsa.encrypt(legacyPublicKey, roomKey)]);
		const privateRecipient = await RoomKeyWrap.importPrivateKey(privateKey);
		await expect(RoomKeyWrap.unwrap(privateRecipient, roomId, legacyWrapped, kid)).resolves.toEqual([kid, roomKey]);
		await expect(RoomKeyWrap.unwrap(privateRecipient, roomId, legacyWrapped, 'other-epoch')).rejects.toThrow('Unexpected E2EE room key ID');
	});

	it.each(['rsa-4096', 'hpke-p521', 'hpke-xwing'])(
		'restores a %s recipient from its password-protected backup and verifies the room key context',
		async (suite) => {
			const { publicKey, privateKey } = await RoomKeyWrap.generate(suite);
			const keychain = new Keychain('user-one');
			const backup = await keychain.encryptKey(privateKey, 'encryption password');
			const restored = await keychain.decryptKey(JSON.stringify(backup), 'encryption password');

			const recipient = await RoomKeyWrap.importPublicKey(publicKey);
			const wrapped = await RoomKeyWrap.wrap(recipient, roomId, kid, roomKey.buffer);
			const privateRecipient = await RoomKeyWrap.importPrivateKey(restored);

			await expect(RoomKeyWrap.unwrap(privateRecipient, roomId, wrapped, kid)).resolves.toEqual([kid, roomKey]);
			await expect(RoomKeyWrap.unwrap(privateRecipient, roomId, wrapped, 'other-epoch')).rejects.toThrow('Unexpected E2EE room key ID');
			await expect(RoomKeyWrap.unwrap(privateRecipient, 'room-two', wrapped)).rejects.toThrow();
			await expect(RoomKeyWrap.unwrap(privateRecipient, roomId, wrapped.replace(kid, 'key-two'))).rejects.toThrow();
			await expect(RoomKeyWrap.unwrap(privateRecipient, roomId, wrapped.replace(suite, 'unknown-suite'))).rejects.toThrow();
			const tampered = wrapped.replace(/("key-one",")([A-Za-z0-9+/])/, (_, prefix, char) => prefix + (char === 'A' ? 'B' : 'A'));
			await expect(RoomKeyWrap.unwrap(privateRecipient, roomId, tampered)).rejects.toThrow();
		},
		15_000,
	);

	it('rejects a malformed HPKE key even when it also contains a valid legacy JWK', async () => {
		const { publicKey, privateKey } = await RoomKeyWrap.generate();
		await expect(RoomKeyWrap.importPublicKey(JSON.stringify({ ...JSON.parse(publicKey), suite: 'unknown' }))).rejects.toThrow(
			'Invalid HPKE account key',
		);
		await expect(RoomKeyWrap.importPrivateKey(JSON.stringify({ ...JSON.parse(privateKey), suite: 'unknown' }))).rejects.toThrow(
			'Invalid HPKE account key',
		);
	});

	it('rejects unknown enrollment suites', async () => {
		await expect(RoomKeyWrap.generate('unknown-suite')).rejects.toThrow('Unsupported E2EE key wrapping suite');
	});
});
