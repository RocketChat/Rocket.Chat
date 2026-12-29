import { Binary } from './binary.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Tolerates characters outside the alphabet, unlike `atob`, so that a malformed message fails to decrypt instead of
 * failing to parse.
 */
const decode = (base64: string): Uint8Array<ArrayBuffer> => {
	const padding = base64.match(/={1,2}$/)?.[0].length ?? 0;
	const bytes = new Uint8Array(Math.floor((base64.length * 3) / 4) - padding);

	let length = 0;
	let first = 0;
	let second = 0;
	let third = 0;

	for (let i = 0; i < base64.length; i++) {
		const position = i % 4;
		const value = ALPHABET.indexOf(base64[i]);

		if (position < 2 && base64[i] === '=') {
			throw new Error('invalid base64 string');
		}

		if (position === 0) {
			first = Math.max(value, 0) << 2;
		} else if (position === 1) {
			bytes[length++] = first | (Math.max(value, 0) >> 4);
			second = (Math.max(value, 0) & 0x0f) << 4;
		} else if (position === 2 && value >= 0) {
			bytes[length++] = second | (value >> 2);
			third = (value & 0x03) << 6;
		} else if (value >= 0) {
			bytes[length++] = third | value;
		}
	}

	return bytes;
};

export const Base64 = {
	encode: (bytes: Uint8Array<ArrayBuffer>): string => btoa(Binary.encode(new Uint8Array(bytes).buffer)),
	decode,
};
