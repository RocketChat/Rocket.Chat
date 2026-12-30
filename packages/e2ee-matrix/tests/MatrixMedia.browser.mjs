import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';

const input = resolve(process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src'), 'MatrixMedia.ts');
const content = resolve(input, '../MatrixMediaContent.ts');

test('Matrix encrypted attachments v2 in Chromium', async (t) => {
	assert(existsSync(input), 'No Matrix encrypted media capability');
	const { output } = await build({
		configFile: false,
		base: './',
		logLevel: 'error',
		plugins: [
			{
				name: 'matrix-media-test',
				resolveId: (id) => (id === 'media-test' ? `\0${id}` : undefined),
				load: (id) => (id === '\0media-test' ? `export * from '${input}'; export * from '${content}';` : undefined),
			},
		],
		build: {
			write: false,
			rolldownOptions: { input: 'media-test', preserveEntrySignatures: 'strict', output: { entryFileNames: 'media.js' } },
		},
	});
	const browser = await chromium.launch();
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.route('**/*', (route) => {
		const { origin, pathname } = new URL(route.request().url());
		if (origin !== 'https://matrix.test') return route.abort();
		if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
		const file = output.find(({ fileName }) => `/${fileName}` === pathname);
		if (!file) return route.abort();
		return file.type === 'chunk'
			? route.fulfill({ contentType: 'text/javascript', body: file.code })
			: route.fulfill({ contentType: 'application/wasm', body: Buffer.from(file.source) });
	});
	await page.goto('https://matrix.test/');
	await page.evaluate(async () => {
		const base64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=+$/, '');
		const digest = async (data) => base64(await crypto.subtle.digest('SHA-256', data));
		const plain = crypto.getRandomValues(new Uint8Array(4099));
		const same = (bytes) => bytes.length === plain.length && bytes.every((value, i) => value === plain[i]);
		const url = 'mxc://matrix.test:8448/media-123_abc';
		const key = await crypto.subtle.generateKey({ name: 'AES-CTR', length: 256 }, true, ['encrypt', 'decrypt']);
		const counter = new Uint8Array(16);
		counter.set(crypto.getRandomValues(new Uint8Array(8)));
		const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CTR', counter, length: 64 }, key, plain));
		const media = {
			msgtype: 'm.image',
			body: 'Caption / example',
			filename: 'photo.png',
			info: { mimetype: 'image/png', size: plain.length, w: 40, h: 48 },
			file: {
				url,
				v: 'v2',
				key: await crypto.subtle.exportKey('jwk', key),
				iv: base64(counter),
				hashes: { sha256: await digest(encrypted) },
			},
		};
		window.fixture = { ...(await import('/media.js')), plain, same, digest, encrypted, media, url };
	});

	await t.test(
		'independent WebCrypto reads Rust ciphertext, SHA-256, fresh JWKs and counters for files, images, audio, video and recorder voice',
		async () => {
			await page.evaluate(async () => {
				const { prepareMatrixMedia, digest, plain, same, url } = window.fixture;
				const keys = new Set();
				const ivs = new Set();
				for (const [type, msgtype, voice] of [
					['application/pdf', 'm.file', false],
					['', 'm.file', false],
					['image/png', 'm.image', false],
					['video/webm; codecs=vp8', 'm.video', false],
					['audio/ogg; codecs=opus', 'm.audio', false],
					['audio/mpeg', 'm.audio', true],
					['audio/mpeg', 'm.audio', true],
				]) {
					const source = new File([plain], 'private media', { type });
					let bytes;
					const content = await prepareMatrixMedia(
						source,
						plain.length,
						async (...args) => {
							if (bytes || args.length !== 1 || !(args[0] instanceof Uint8Array) || same(args[0])) throw new Error('Unsafe upload');
							[bytes] = args;
							return url;
						},
						voice,
					);
					const { file, info } = content;
					if (
						content.msgtype !== msgtype ||
						content.body !== source.name ||
						content.filename !== source.name ||
						info.size !== plain.length ||
						info.mimetype !== (type.split(';')[0] || 'application/octet-stream') ||
						!!content['org.matrix.msc3245.voice'] !== voice ||
						'url' in content ||
						'thumbnail_url' in info ||
						'thumbnail_file' in info ||
						file.url !== url ||
						file.v !== 'v2'
					)
						throw new Error('Wrong Matrix event');
					if (
						file.key.alg !== 'A256CTR' ||
						file.key.kty !== 'oct' ||
						!file.key.ext ||
						!/^[\w-]{43}$/.test(file.key.k) ||
						keys.has(file.key.k) ||
						ivs.has(file.iv) ||
						file.hashes.sha256 !== (await digest(bytes))
					)
						throw new Error('Bad v2 descriptor');
					keys.add(file.key.k);
					ivs.add(file.iv);
					const key = await crypto.subtle.importKey('jwk', file.key, 'AES-CTR', false, ['decrypt']);
					const counter = Uint8Array.from(atob(file.iv), (c) => c.charCodeAt(0));
					if (file.iv.length !== 22 || counter.subarray(8).some(Boolean)) throw new Error('Invalid v2 counter');
					const result = await crypto.subtle.decrypt({ name: 'AES-CTR', counter, length: 64 }, key, bytes);
					if (!same(new Uint8Array(result))) throw new Error('WebCrypto did not recover original data');
				}
			});
		},
	);

	await t.test('Rust opens independent WebCrypto media and ignores secondary resources, markup and unrelated fields', async () => {
		await page.evaluate(async () => {
			const { parseMatrixMedia, openMatrixMedia, same, media, encrypted, url } = window.fixture;
			const copy = structuredClone(media);
			copy.info.thumbnail_file = { ...copy.file, url: 'mxc://other.test/thumb' };
			copy.formatted_body = '<img src="https://other.test/">';
			copy.file.key.extra = 'hidden';
			const parsed = parseMatrixMedia(copy);
			if (
				parsed.body !== copy.body ||
				parsed.filename !== copy.filename ||
				'thumbnail_file' in parsed.info ||
				'formatted_body' in parsed ||
				'extra' in parsed.file.key
			)
				throw new Error('Unsafe projection');
			for (const [msgtype, mimetype, expected] of [
				['m.image', 'image/png', 'image/png'],
				['m.audio', 'audio/webm;codecs=opus', 'audio/webm'],
				['m.file', 'text/html', 'application/octet-stream'],
				['m.video', 'video/webm', 'video/webm'],
				['m.file', 'image/png', 'application/octet-stream'],
				['m.file', 'video/webm', 'application/octet-stream'],
			]) {
				const raw = { ...media, msgtype, info: { ...media.info, mimetype } };
				if (msgtype === 'm.audio') {
					delete raw.filename;
					raw.body = 'Voice message';
					raw['org.matrix.msc3245.voice'] = {};
					raw['org.matrix.msc1767.audio'] = { duration: 123, waveform: [0, 100, 1024] };
					const voice = parseMatrixMedia(raw);
					if (!voice['org.matrix.msc3245.voice'] || voice.filename !== raw.body) throw new Error('Lost voice marker or fallback name');
				}
				const blob = await openMatrixMedia(raw, async (...args) => {
					if (args.length !== 2 || args[0] !== url || args[1] !== encrypted.length) throw new Error('Unsafe request');
					raw.file = null;
					return encrypted;
				});
				if (blob.type !== expected || !same(new Uint8Array(await blob.arrayBuffer()))) throw new Error('Bad media data or MIME');
			}
		});
	});

	await t.test('encrypts and opens an audio-only MP4 without treating the filename as video', async () => {
		await page.evaluate(async () => {
			const { prepareMatrixMedia, openMatrixMedia, plain, same, url } = window.fixture;
			const audio = new File([plain], 'interview.mp4', { type: 'audio/mp4; codecs=mp4a.40.2' });
			let ciphertext;
			const content = await prepareMatrixMedia(audio, -1, async (bytes) => {
				ciphertext = bytes;
				return url;
			});
			if (content.msgtype !== 'm.audio' || content.filename !== audio.name) throw new Error('Expected typed MP4 audio');
			const blob = await openMatrixMedia(content, async () => ciphertext);
			if (blob.type !== 'audio/mp4' || !same(new Uint8Array(await blob.arrayBuffer()))) throw new Error('Wrong MP4 audio bytes or MIME');
		});
	});

	await t.test('Chromium decodes the original WebM frames only after a verified attachment round trip', { timeout: 8000 }, async () => {
		await page.evaluate(async () => {
			const { prepareMatrixMedia, openMatrixMedia, url } = window.fixture;
			// Three solid blue VP8 frames keep this playback check independent of recording devices and timers.
			const webm = atob(`
GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwH/////////EU2bdKtNu4tT
q4QVSalmU6yBoU27i1OrhBZUrmtTrIHGTbuMU6uEElTDZ1OsggET7AEAAAAAAABoAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBNgIRMYXZm
V0GETGF2ZkSJiECCwAAAAAAAFlSua8iuAQAAAAAAAD/XgQFzxYgAAAAAAAAAAZyBACK1nIN1bmSI
gQCGhVZfVlA4g4EBI+ODhAvrwgDgkLCBQLqBMJqBAlWwhFW5gQESVMNnrHNzqWPAi2PFiAAAAAAA
AAABZ8iYRaOHRU5DT0RFUkSHi0xhdmMgbGlidnB4H0O2dfbngQCjwYEAAIBQAwCdASpAADAAAEcI
hYWIhYSIAgICdaoD+AIHCNVnmY830gD+/00S//xYV/FhX8WFf/FhX/z8zu3F/OYAo5aBAMgA0QEA
BRCsABgAGFgv9AAIjAAAo5aBAZAA0QEABRCsABgAGFgv9AAIjAAA`);
			const inputFile = new File([Uint8Array.from(webm, (c) => c.charCodeAt(0))], 'clip.webm', { type: 'video/webm' });
			let ciphertext;
			const media = await prepareMatrixMedia(inputFile, inputFile.size, async (bytes) => {
				ciphertext = bytes;
				return url;
			});
			if (media.msgtype !== 'm.video') throw new Error('Expected typed video event');
			const damaged = ciphertext.slice();
			damaged[0] ^= 1;
			const accepted = await openMatrixMedia(media, async () => damaged).then(
				() => true,
				() => false,
			);
			if (accepted) throw new Error('Tampered video accepted');
			const clip = await openMatrixMedia(media, async () => ciphertext);
			if (clip.type !== 'video/webm') throw new Error('Wrong video type');
			const player = document.createElement('video');
			player.muted = true;
			const local = URL.createObjectURL(clip);
			try {
				player.src = local;
				await player.play();
				if (player.videoWidth !== 64 || player.videoHeight !== 48) throw new Error('Unexpected decoded video dimensions');
			} finally {
				player.pause();
				URL.revokeObjectURL(local);
			}
		});
	});

	await t.test('blocks unsupported media on both paths, including attempts to fall back to generic files', async () => {
		await page.evaluate(async () => {
			const { prepareMatrixMedia, openMatrixMedia, media, plain } = window.fixture;
			const unexpectedAccess = async () => {
				throw new Error('Unexpected media request');
			};
			const mismatched = { ...media, msgtype: 'm.audio', filename: 'movie.webm', info: { size: plain.length, mimetype: 'video/webm' } };
			const rejected = await openMatrixMedia(mismatched, unexpectedAccess).then(
				() => false,
				(error) => error.message === 'Unsupported Matrix attachment',
			);
			if (!rejected) throw new Error('Video accepted as audio');
			for (const [name, type, msgtype] of [
				['movie.mp4', 'video/mp4', 'm.video'],
				['movie.MOV', 'application/octet-stream', 'm.file'],
				['movie.mp4', '', 'm.file'],
				['movie.dat', 'video/mp4', 'm.file'],
				['movie.mp4', 'image/png', 'm.image'],
				['movie.mkv', 'video/webm', 'm.video'],
				['drawing.svg', 'image/svg+xml', 'm.image'],
				['clip.wma', 'audio/x-ms-wma', 'm.audio'],
			]) {
				const reject = async (operation) => {
					try {
						await operation();
					} catch (error) {
						if (error.message === 'Unsupported Matrix attachment') return;
					}
					throw new Error(`Unsupported media was not refused safely: ${name} (${msgtype})`);
				};
				await reject(() => prepareMatrixMedia(new File([plain], name, { type }), -1, unexpectedAccess));
				for (const kind of new Set([msgtype, 'm.file'])) {
					const raw = {
						...media,
						msgtype: kind,
						filename: name,
						info: { size: plain.length, mimetype: type || 'application/octet-stream' },
					};
					await reject(() => openMatrixMedia(raw, unexpectedAccess));
				}
			}
		});
	});

	await t.test('refuses modified, truncated, oversized and hash-mismatched ciphertext before returning a Blob', async () => {
		await page.evaluate(async () => {
			const { openMatrixMedia, media, encrypted } = window.fixture;
			const tampered = encrypted.slice();
			tampered[1024] ^= 1;
			const mismatch = structuredClone(media);
			mismatch.file.hashes.sha256 = 'A'.repeat(43);
			for (const [content, bytes] of [
				[media, tampered],
				[mismatch, encrypted],
				[media, encrypted.subarray(1)],
				[media, new Uint8Array(encrypted.length + 1)],
			]) {
				try {
					await openMatrixMedia(content, async () => bytes);
				} catch (error) {
					// oxlint-disable-next-line preserve-caught-error -- An error containing a key must never be logged as a cause.
					if (String(error).includes(media.file.key.k)) throw new Error('Leaked attachment key');
					continue;
				}
				throw new Error('Damaged ciphertext accepted');
			}
		});
	});

	await t.test('retains large attachment metadata and accepts it for upload under the workspace limit', async () => {
		await page.evaluate(() => {
			const { inspectMatrixUpload, parseMatrixMedia, media } = window.fixture;
			const size = 11 * 1024 * 1024;
			const raw = { ...media, info: { ...media.info, size } };
			const historical = parseMatrixMedia(raw);
			if (historical.info.size !== size || historical.filename !== media.filename) throw new Error('Lost attachment history');
			const file = { name: media.filename, type: media.info.mimetype, size };
			for (const limit of [size, -1]) {
				if (inspectMatrixUpload(file, false, limit).info.size !== size) throw new Error('Rejected a permitted file');
			}
		});
	});

	await t.test('rejects malformed or mixed plaintext descriptors before any download', async () => {
		await page.evaluate(async () => {
			const { openMatrixMedia, media } = window.fixture;
			const invalid = [
				['msgtype', 'm.text'],
				['body', ''],
				['filename', '../unsafe'],
				['filename', 'a\u202eb'],
				['org.matrix.msc3245.voice', {}],
				['url', media.file.url],
				['thumbnail_url', media.file.url],
				['info.thumbnail_url', media.file.url],
				['info.url', media.file.url],
				['info', null],
				['info.mimetype', 'text/html'],
				['info.mimetype', 'image/svg+xml'],
				['info.mimetype', 'audio/ogg'],
				['info.mimetype', 'video/webm'],
				['info.size', 0],
				['info.size', -5],
				['info.size', Number.MAX_SAFE_INTEGER + 1],
				['info.size', 3.14],
				['info.size', '9'],
				['file', null],
				['file.v', 'v1'],
				['file.hashes.sha256', 'A'.repeat(42)],
				['file.hashes.sha256', '-'.repeat(43)],
				['file.key.alg', 'A128CTR'],
				['file.key.kty', 'RSA'],
				['file.key.ext', false],
				['file.key.key_ops', ['decrypt']],
				['file.key.k', '+'.repeat(43)],
				['file.key.k', `${'A'.repeat(42)}B`],
				['file.key.k', 'A'.repeat(42)],
				['file.iv', 'A'.repeat(21)],
				['file.iv', `${'A'.repeat(21)}Q`],
				...[
					'https://matrix.test/abc',
					'mxc://a@b/id',
					'mxc://host/../id',
					'mxc://host/%2f',
					'mxc://host/id?x=1',
					'mxc://host:99999/id',
				].map((value) => ['file.url', value]),
			];
			for (const [field, value] of invalid) {
				const raw = structuredClone(media);
				const parts = field.startsWith('org.') ? [field] : field.split('.');
				const last = parts.pop();
				parts.reduce((obj, part) => obj[part], raw)[last] = value;
				let downloaded = false;
				try {
					await openMatrixMedia(raw, async () => {
						downloaded = true;
					});
				} catch (error) {
					if (!downloaded && !String(error).includes(media.file.key.k)) continue;
				}
				throw new Error(`Unsafe descriptor accepted: ${field}`);
			}
		});
	});

	await t.test('rejects invalid files before reading, does not fall back on upload failure, validates upload MXC', async () => {
		await page.evaluate(async () => {
			const { prepareMatrixMedia, plain, url } = window.fixture;
			let reads = 0;
			let uploads = 0;
			const trackUpload = async () => {
				uploads++;
				return url;
			};
			class TrackRead extends File {
				arrayBuffer() {
					reads++;
					return super.arrayBuffer();
				}
			}
			for (const [source, limit, voice] of [
				[new TrackRead([plain], 'big'), plain.length - 1],
				[new TrackRead([plain], 'disabled'), 0],
				[new TrackRead([], 'empty'), -1],
				[new TrackRead([plain], '../private'), -1],
				[new TrackRead([plain], 'text', { type: 'text/plain' }), -1, true],
			]) {
				try {
					await prepareMatrixMedia(source, limit, trackUpload, voice);
				} catch {
					if (!reads && !uploads) continue;
				}
				throw new Error('Read or uploaded an invalid file');
			}
			for (const fail of [true, false]) {
				let attempts = 0;
				try {
					await prepareMatrixMedia(new File([plain], 'photo.png', { type: 'image/png' }), -1, async () => {
						attempts++;
						if (fail) throw new Error('Interrupted');
						return 'https://matrix.test/plain';
					});
				} catch {
					if (attempts === 1) continue;
				}
				throw new Error('Upload did not fail closed');
			}
		});
	});
});
