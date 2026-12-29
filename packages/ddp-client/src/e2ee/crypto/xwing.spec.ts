import { xwing as xwingExample } from '../../../__vectors__/vectors.json';
import { Base64 } from '../base64';
import { PrefixedKey, decrypt } from './xwing';

describe('xwing', () => {
	it('should decrypt the fixed example built from the X-Wing draft test vector', async () => {
		const decrypted = await decrypt(Base64.decode(xwingExample.secretKey), PrefixedKey.decode(xwingExample.prefixed)[1]);

		expect(new TextDecoder().decode(decrypted)).toBe(xwingExample.plaintext);
	});
});

describe('PrefixedKey', () => {
	it('should roundtrip the fixed example', () => {
		const [kid, data] = PrefixedKey.decode(xwingExample.prefixed);

		expect(kid).toBe(xwingExample.keyId);
		expect(PrefixedKey.encode([kid, data])).toBe(xwingExample.prefixed);
	});
});
