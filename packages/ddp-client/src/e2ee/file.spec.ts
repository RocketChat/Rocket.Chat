import { decryptFile, encryptFile } from './file.js';
import { createSha256HashFromText, sha256HashFromArrayBuffer } from './helper.js';

describe('encryptFile', () => {
	it('gives back the original bytes, and hides the name', async () => {
		const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 256).buffer;

		const encrypted = await encryptFile(bytes, 'secret.txt');

		expect(encrypted.name).toBe(await createSha256HashFromText('secret.txt'));
		expect(encrypted.hash).toBe(await sha256HashFromArrayBuffer(bytes));
		expect(new Uint8Array(encrypted.bytes)).not.toEqual(new Uint8Array(bytes));
		expect(new Uint8Array(await decryptFile(encrypted.bytes, encrypted))).toEqual(new Uint8Array(bytes));
	});

	it('refuses a file changed after it was encrypted', async () => {
		const encrypted = await encryptFile(new Uint8Array(10).buffer, 'a.txt');
		new Uint8Array(encrypted.bytes)[0] ^= 1;

		await expect(decryptFile(encrypted.bytes, encrypted)).rejects.toThrow('does not match its hash');
	});
});
