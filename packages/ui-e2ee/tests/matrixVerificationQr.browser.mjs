import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';
import qrCode from 'yaqrcode/qrcode.js';

test('Matrix verification: binary QR bytes survive rendering, PNG capture and file decoding', async (t) => {
	const input = resolve(import.meta.dirname, '../src/verification/matrixVerificationQr.ts');
	assert(existsSync(input), 'No Matrix verification QR renderer or file scanner');
	const [{ output }] = await build({
		configFile: false,
		logLevel: 'error',
		build: { write: false, lib: { entry: input, formats: ['iife'], name: 'verification' } },
	});
	const browser = await chromium.launch();
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.addScriptTag({ content: output.find(({ isEntry }) => isEntry).code });
	const bytes = Uint8Array.from({ length: 120 }, (_, i) => (i * 197) % 128);
	bytes.set(new TextEncoder().encode('MATRIX'));
	bytes.set([2, 0, 0, 28, 128], 6);
	const qr = qrCode(8, 'M');
	qr.addData(String.fromCharCode(...bytes));
	qr.make();
	const side = qr.getModuleCount();
	const pixels = Array.from({ length: side * side }, (_, i) => Number(qr.isDark(Math.floor(i / side), i % side)));
	const matched = await page.evaluate(
		async ({ pixels, bytes }) => {
			const canvas = document.createElement('canvas');
			globalThis.verification.drawMatrixQr(canvas, new Uint8ClampedArray(pixels));
			const image = await new Promise((resolve) => canvas.toBlob(resolve));
			const decoded = await globalThis.verification.readMatrixQr(new File([image], 'matrix.png', { type: 'image/png' }));
			return decoded.length === bytes.length && decoded.every((byte, i) => byte === bytes[i]);
		},
		{ pixels, bytes: Array.from(bytes) },
	);
	assert(matched, 'The scanner must return the original bytes, not a decoded string');
	const rejected = await page.evaluate(async () => {
		const blank = document.createElement('canvas');
		const file = await new Promise((resolve) => blank.toBlob(resolve));
		return globalThis.verification.readMatrixQr(file).then(
			() => false,
			() => true,
		);
	});
	assert(rejected, 'An image without a QR code must not produce a scan action');
});
