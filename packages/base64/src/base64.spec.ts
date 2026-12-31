import { Base64 } from './base64.js';

describe('empty input', () => {
	it('should encode empty string', () => {
		expect(Base64.encode(new Uint8Array(0))).toStrictEqual('');
	});

	it('should decode empty string', () => {
		expect(Base64.decode('')).toStrictEqual(new Uint8Array(new ArrayBuffer(0)));
	});
});

describe('text examples', () => {
	it.each([
		['pleasure.', 'cGxlYXN1cmUu'],
		['leasure.', 'bGVhc3VyZS4='],
		['easure.', 'ZWFzdXJlLg=='],
		['asure.', 'YXN1cmUu'],
		['sure.', 'c3VyZS4='],
	])('encodes and decodes %p', (txt, res) => {
		const encoded = Base64.encode(Buffer.from(txt, 'ascii'));
		expect(encoded).toBe(res);

		const decoded = Buffer.from(Base64.decode(res)).toString('ascii');
		expect(decoded).toBe(txt);
	});
});

describe('non-text examples', () => {
	it.each([
		[[0, 0, 0], 'AAAA'],
		[[0, 0, 1], 'AAAB'],
	])('encodes and decodes %p', (array, b64) => {
		const encoded = Base64.encode(array);
		expect(encoded).toBe(b64);

		const decoded = Base64.decode(b64);
		const expectedAsBinary = Uint8Array.from({ length: array.length }, (_, i) => array[i]);
		expect(decoded).toStrictEqual(expectedAsBinary);
	});
});

describe('invalid input', () => {
	it.each([['!!!!'], ['A!AA'], ['AA!A'], ['!AAA'], ['AAA*'], ['AB CD'], ['AA\nA='], ['é'], ['AA-_']])('throws on invalid characters in %p', (input) => {
		expect(() => Base64.decode(input)).toThrow('invalid base64 string');
	});

	it('throws on padding in the first two positions of a block', () => {
		expect(() => Base64.decode('=AAA')).toThrow('invalid base64 string');
		expect(() => Base64.decode('A=AA')).toThrow('invalid base64 string');
	});
});

describe('padding', () => {
	it.each([['AA=A'], ['AA==AAAA'], ['AAAA===='], ['AA='], ['A===']])('rejects invalid padding in %p', (input) => {
		expect(() => Base64.decode(input)).toThrow('invalid base64 string');
	});

	it.each([
		['Zg==', 'f'],
		['Zm8=', 'fo'],
		['Zm9v', 'foo'],
		['Zg', 'f'],
		['Zm8', 'fo'],
	])('decodes valid input %p', (input, expected) => {
		expect(Base64.decode(input)).toStrictEqual(Uint8Array.from(Buffer.from(expected, 'ascii')));
	});
});

describe('string encoding', () => {
	it('encodes an ASCII string', () => {
		expect(Base64.encode('Hello')).toBe('SGVsbG8=');
	});

	it('rejects characters outside the supported byte range', () => {
		expect(() => Base64.encode('₹')).toThrow('Not ascii. Base64.encode can only take ascii strings.');
	});

	it('creates a zero-initialized binary array', () => {
		expect(Base64.newBinary(3)).toStrictEqual(Uint8Array.from([0, 0, 0]));
	});
});
