import { binb2hex } from './binb2hex.js';
import { core } from './core.js';

const encoder = new TextEncoder();

export function SHA256(input: string) {
	const bytes = encoder.encode(input);
	const bin: number[] = [];
	for (let i = 0; i < bytes.length; i++) {
		bin[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
	}
	return binb2hex(core(bin, bytes.length * 8));
}
