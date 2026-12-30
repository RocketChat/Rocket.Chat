import assert from 'node:assert/strict';
import { createCipheriv, createHmac, generateKeyPairSync, hkdfSync, sign } from 'node:crypto';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';

const input = resolve(process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src'), 'MatrixSecrets.ts');
const user = '@owner:matrix.test';
const names = {
	master: 'm.cross_signing.master',
	selfSigning: 'm.cross_signing.self_signing',
	userSigning: 'm.cross_signing.user_signing',
	backup: 'm.megolm_backup.v1',
	hydration: 'org.matrix.msc3814',
};
const id = '00112233445566778899aabbccddeeff';
const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const bytes = (start, size = 32) => Buffer.from(Array.from({ length: size }, (_, i) => start + i));
const base64 = (value) => value.toString('base64').replace(/=+$/, '');
const parity = (value) => value.reduce((a, b) => a ^ b, 0);

// Reference vectors use byte-wise radix conversion and Node/OpenSSL, not the browser implementation.
function convert(digits, from, to) {
	const result = [];
	for (let carry of digits) {
		for (let i = 0; i < result.length; ++i) {
			carry += result[i] * from;
			result[i] = carry % to;
			carry = Math.floor(carry / to);
		}
		while (carry) {
			result.push(carry % to);
			carry = Math.floor(carry / to);
		}
	}
	return result.reverse();
}

function recoveryKey(raw, prefix = [0x8b, 1], checksum = 0) {
	const payload = [...prefix, ...raw];
	return convert([...payload, parity(payload) ^ checksum], 256, 58)
		.map((digit) => alphabet[digit])
		.join('');
}

function encrypt(key, name, iv, text) {
	const material = Buffer.from(hkdfSync('sha256', key, Buffer.alloc(32), name, 64));
	const cipher = createCipheriv('aes-256-ctr', material.subarray(0, 32), iv);
	const ciphertext = Buffer.concat([cipher.update(text), cipher.final()]);
	const mac = createHmac('sha256', material.subarray(32)).update(ciphertext).digest();
	return { iv: iv.toString('base64'), ciphertext: ciphertext.toString('base64'), mac: mac.toString('base64') };
}

function vector(seeds, raw) {
	const { iv, mac } = encrypt(raw, '', bytes(80, 16), Buffer.alloc(32));
	const data = {
		'm.secret_storage.default_key': { key: id },
		[`m.secret_storage.key.${id}`]: { algorithm: 'm.secret_storage.v1.aes-hmac-sha2', iv, mac },
	};
	for (const [i, field] of Object.keys(names).entries()) {
		const name = names[field];
		data[name] = { encrypted: { [id]: encrypt(raw, name, bytes(16 * i, 16), seeds[field]) } };
	}
	return data;
}

function directory() {
	const keys = {};
	const seeds = {};
	let master;
	let masterId;
	for (const [field, usage] of [
		['master', 'master'],
		['selfSigning', 'self_signing'],
		['userSigning', 'user_signing'],
	]) {
		const { privateKey, publicKey } = generateKeyPairSync('ed25519');
		seeds[field] = base64(Buffer.from(privateKey.export({ format: 'jwk' }).d, 'base64url'));
		const pub = base64(Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url'));
		const payload = { keys: { [`ed25519:${pub}`]: pub }, usage: [usage], user_id: user };
		if (field === 'master') {
			master = privateKey;
			masterId = `ed25519:${pub}`;
		} else {
			const signature = sign(null, Buffer.from(JSON.stringify(payload)), master);
			payload.signatures = { [user]: { [masterId]: base64(signature) } };
		}
		keys[`${usage}_keys`] = { [user]: payload };
	}
	return { keys, seeds };
}

test('Matrix secret storage in Chromium', async (t) => {
	const { output } = await build({
		configFile: false,
		logLevel: 'error',
		build: { write: false, rolldownOptions: { input, preserveEntrySignatures: 'strict', output: { entryFileNames: 'secrets.js' } } },
	});
	const browser = await chromium.launch();
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.route('**/*', (route) => {
		const { origin, pathname } = new URL(route.request().url());
		if (origin !== 'https://matrix.test') return route.abort();
		if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
		const file = output.find((item) => item.type === 'chunk' && `/${item.fileName}` === pathname);
		return file ? route.fulfill({ contentType: 'text/javascript', body: file.code }) : route.abort();
	});
	await page.goto('https://matrix.test/');
	const call = (method, ...args) => page.evaluate(async ([method, args]) => (await import('/secrets.js'))[method](...args), [method, args]);
	const raw = bytes(0);
	const key = recoveryKey(raw);
	const seeds = Object.fromEntries(Object.keys(names).map((field, i) => [field, base64(bytes((i + 1) * 32))]));
	const data = vector(seeds, raw);

	await t.test('opens independently encrypted padded Matrix vectors with a compact recovery key', async () => {
		const result = await call('unseal', data, key);
		assert(Object.keys(names).every((field) => result[field] === seeds[field]));
		const padded = vector({ ...seeds, backup: `${seeds.backup}=` }, raw);
		assert((await call('unseal', padded, key)).backup === seeds.backup);
	});

	await t.test('emits Matrix recovery parity, IVs, key check, ciphertext and MACs readable by an independent client', async () => {
		const { accountData, recoveryKey } = await call('seal', seeds);
		assert(/^(?:[1-9A-HJ-NP-Za-km-z]{4} ){11}[1-9A-HJ-NP-Za-km-z]{1,4}$/.test(recoveryKey));
		const encoded = Buffer.from(
			convert(
				[...recoveryKey.replaceAll(' ', '')].map((c) => alphabet.indexOf(c)),
				58,
				256,
			),
		);
		assert(encoded.length === 35 && encoded[0] === 0x8b && encoded[1] === 1 && parity(encoded) === 0);
		const secret = encoded.subarray(2, 34);
		const keyId = accountData['m.secret_storage.default_key'].key;
		assert(/^[a-f0-9]{32}$/.test(keyId));
		const check = accountData[`m.secret_storage.key.${keyId}`];
		assert.equal(check.algorithm, 'm.secret_storage.v1.aes-hmac-sha2');
		const ivs = new Set();
		for (const [field, name] of [['check', ''], ...Object.entries(names)]) {
			const item = name ? accountData[name].encrypted[keyId] : check;
			const iv = Buffer.from(item.iv, 'base64');
			assert(iv.length === 16 && (iv[8] & 128) === 0 && !ivs.has(item.iv));
			ivs.add(item.iv);
			const expected = encrypt(secret, name, iv, name ? seeds[field] : Buffer.alloc(32));
			for (const prop of name ? ['iv', 'mac', 'ciphertext'] : ['iv', 'mac']) {
				assert(item[prop] === expected[prop].replace(/=+$/, ''));
			}
		}
		const json = JSON.stringify(accountData);
		assert(!json.includes(recoveryKey) && Object.values(seeds).every((seed) => !json.includes(seed)));
		const result = await call('unseal', accountData, recoveryKey);
		assert(Object.keys(names).every((field) => result[field] === seeds[field]));
	});

	await t.test('rejects wrong or malformed recovery keys, tampered check and payloads, and swapped names', async () => {
		for (const invalid of [recoveryKey(bytes(1)), recoveryKey(raw, [0x8b, 2]), recoveryKey(raw, undefined, 1), `1${key}`, `${key}0`]) {
			await assert.rejects(call('unseal', data, invalid));
		}
		const corrupt = (s) => (s.startsWith('A') ? 'B' : 'A') + s.slice(1);
		for (const field of ['iv', 'mac', 'algorithm']) {
			const copy = structuredClone(data);
			const check = copy[`m.secret_storage.key.${id}`];
			check[field] = corrupt(check[field]);
			await assert.rejects(call('unseal', copy, key));
		}
		for (const field of ['mac', 'ciphertext', 'iv']) {
			const copy = structuredClone(data);
			const item = copy[names.selfSigning].encrypted[id];
			item[field] = corrupt(item[field]);
			await assert.rejects(call('unseal', copy, key));
		}
		await assert.rejects(call('unseal', { ...data, [names.master]: data[names.userSigning] }, key));
		await assert.rejects(call('unseal', { ...data, [names.backup]: undefined }, key));
		await assert.rejects(call('unseal', vector({ ...seeds, backup: 'bad' }, raw), key));
		await assert.rejects(call('seal', { ...seeds, backup: undefined }));
	});

	await t.test('binds every signing seed to its owner, role, public key ID and master signature before import', async () => {
		const { keys, seeds } = directory();
		await call('verifySeeds', seeds, user, keys);
		await assert.rejects(call('verifySeeds', seeds, '@other:matrix.test', keys));
		for (const field of Object.keys(seeds)) {
			await assert.rejects(call('verifySeeds', { ...seeds, [field]: base64(bytes(1)) }, user, keys));
		}
		for (const name of ['self_signing_keys', 'user_signing_keys']) {
			const invalid = structuredClone(keys);
			invalid[name][user].signatures = keys[name === 'self_signing_keys' ? 'user_signing_keys' : 'self_signing_keys'][user].signatures;
			await assert.rejects(call('verifySeeds', seeds, user, invalid));
		}
		for (const replacement of [
			{ user_id: '@other:matrix.test' },
			{ usage: ['self_signing'] },
			{ keys: { 'ed25519:wrong': Object.values(keys.master_keys[user].keys)[0] } },
		]) {
			const invalid = structuredClone(keys);
			Object.assign(invalid.master_keys[user], replacement);
			await assert.rejects(call('verifySeeds', seeds, user, invalid));
		}
	});
});
