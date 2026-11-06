import { Base64 } from './base64.js';

describe('Base64', () => {
	it.each([0, 1, 2, 3, 255, 256])('reads back the %d bytes it wrote', (length) => {
		const bytes = Uint8Array.from({ length }, (_, i) => i);

		expect(Base64.decode(Base64.encode(bytes))).toEqual(bytes);
	});

	it('writes only the bytes of a view of a larger Node buffer', () => {
		expect(Base64.encode(Buffer.from([0, 1, 2, 3]).subarray(1, 3))).toBe('AQI=');
	});

	it('decodes text with characters outside the alphabet instead of throwing', () => {
		expect(Base64.decode('AQID-_ID')).toHaveLength(6);
		expect(Base64.decode('AQID\n')).toHaveLength(3);
	});

	it('refuses padding where data must be', () => {
		expect(() => Base64.decode('AQID=')).toThrow('invalid base64 string');
	});
});
