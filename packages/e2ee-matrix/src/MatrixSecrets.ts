import type { DeviceOperations } from './MatrixRequest.js';

type AccountData = DeviceOperations['setupRecovery']['body']['accountData'];
export type Seeds = { master: string; selfSigning: string; userSigning: string; backup?: string; hydration?: string };

type Json = Record<string, unknown>;

const algorithm = 'm.secret_storage.v1.aes-hmac-sha2';
const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const names = {
	master: 'm.cross_signing.master',
	selfSigning: 'm.cross_signing.self_signing',
	userSigning: 'm.cross_signing.user_signing',
	backup: 'm.megolm_backup.v1',
	hydration: 'org.matrix.msc3814',
} as const;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const zeros = new Uint8Array(32);

function object(value: unknown): Json {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new Error('Invalid Matrix key data');
	}
	return value as Json;
}

function base64(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes)).replace(/=+$/, '');
}

function decode(value: unknown, length: number, max = length): Uint8Array<ArrayBuffer> {
	if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
		throw new Error('Invalid Matrix key encoding');
	}
	const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
	if (bytes.length < length || bytes.length > max || base64(bytes) !== value.replace(/=+$/, '')) {
		throw new Error('Invalid Matrix key encoding');
	}
	return bytes;
}

const parity = (bytes: Uint8Array) => bytes.reduce((xor, byte) => xor ^ byte, 0);

function encodeRecoveryKey(raw: Uint8Array): string {
	const payload = new Uint8Array(35);
	payload.set([0x8b, 1]);
	payload.set(raw, 2);
	payload[34] = parity(payload);
	let value = BigInt(0);
	for (const byte of payload) {
		value = value * BigInt(256) + BigInt(byte);
	}
	let encoded = '';
	while (value) {
		encoded = alphabet[Number(value % BigInt(58))] + encoded;
		value /= BigInt(58);
	}
	return encoded.replace(/(.{4})(?=.)/g, '$1 ');
}

function decodeRecoveryKey(key: string): Uint8Array<ArrayBuffer> {
	const encoded = key.replace(/\s/g, '');
	if (encoded.length !== 48) {
		throw new Error('Invalid Matrix recovery key');
	}
	let value = BigInt(0);
	for (const c of encoded) {
		const digit = alphabet.indexOf(c);
		if (digit < 0) {
			throw new Error('Invalid Matrix recovery key');
		}
		value = value * BigInt(58) + BigInt(digit);
	}
	const payload = new Uint8Array(35);
	for (let i = payload.length - 1; i >= 0; i--) {
		payload[i] = Number(value % BigInt(256));
		value /= BigInt(256);
	}
	if (value || payload[0] !== 0x8b || payload[1] !== 1 || parity(payload) !== 0) {
		throw new Error('Invalid Matrix recovery key');
	}
	return payload.subarray(2, 34);
}

async function storageKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
	const key = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits']);
	raw.fill(0);
	return key;
}

async function derive(key: CryptoKey, name: string) {
	const params = { name: 'HKDF', hash: 'SHA-256', salt: zeros, info: encoder.encode(name) };
	const material = new Uint8Array(await crypto.subtle.deriveBits(params, key, 512));
	const [aes, mac] = await Promise.all([
		crypto.subtle.importKey('raw', material.subarray(0, 32), 'AES-CTR', false, ['encrypt', 'decrypt']),
		crypto.subtle.importKey('raw', material.subarray(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']),
	]);
	material.fill(0);
	return { aes, mac };
}

function counter(iv: Uint8Array<ArrayBuffer>) {
	return { name: 'AES-CTR', counter: iv, length: 64 };
}

async function encrypt(key: CryptoKey, name: string, plaintext: Uint8Array<ArrayBuffer>) {
	const { aes, mac } = await derive(key, name);
	const iv = crypto.getRandomValues(new Uint8Array(16));
	// Matrix reserves bit 63 to prevent the low 64-bit counter from wrapping.
	iv[8] &= 0x7f;
	const ciphertext = await crypto.subtle.encrypt(counter(iv), aes, plaintext);
	const tag = await crypto.subtle.sign('HMAC', mac, ciphertext);
	return { iv: base64(iv), ciphertext: base64(new Uint8Array(ciphertext)), mac: base64(new Uint8Array(tag)) };
}

export async function seal(seeds: Seeds): Promise<{ accountData: AccountData; recoveryKey: string }> {
	const raw = crypto.getRandomValues(new Uint8Array(32));
	const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
	const recoveryKey = encodeRecoveryKey(raw);
	const key = await storageKey(raw);
	const { iv, mac } = await encrypt(key, '', zeros);
	const sealField = async (field: keyof Seeds) => {
		const plaintext = encoder.encode(base64(decode(seeds[field], 32)));
		return { encrypted: { [id]: await encrypt(key, names[field], plaintext) } };
	};
	const accountData: AccountData = {
		'm.secret_storage.default_key': { key: id },
		[names.master]: await sealField('master'),
		[names.selfSigning]: await sealField('selfSigning'),
		[names.userSigning]: await sealField('userSigning'),
		[names.backup]: await sealField('backup'),
	};
	accountData[`m.secret_storage.key.${id}`] = { algorithm, iv, mac };
	if (seeds.hydration) accountData[names.hydration] = await sealField('hydration');
	return { accountData, recoveryKey };
}

async function authenticate(mac: CryptoKey, tag: unknown, ciphertext: ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<void> {
	if (!(await crypto.subtle.verify('HMAC', mac, decode(tag, 32), ciphertext))) {
		throw new Error('Incorrect Matrix recovery key or damaged secret storage');
	}
}

export async function unseal(accountData: Json, recoveryKey: string): Promise<Seeds> {
	const id = object(accountData['m.secret_storage.default_key']).key;
	if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) {
		throw new Error('Invalid Matrix secret storage key ID');
	}
	const check = object(accountData[`m.secret_storage.key.${id}`]);
	if (check.algorithm !== algorithm) {
		throw new Error('Unsupported Matrix secret storage algorithm');
	}
	const key = await storageKey(decodeRecoveryKey(recoveryKey));
	const { aes, mac } = await derive(key, '');
	await authenticate(mac, check.mac, await crypto.subtle.encrypt(counter(decode(check.iv, 16)), aes, zeros));

	const decrypt = async (name: string) => {
		const item = object(object(object(accountData[name]).encrypted)[id]);
		const keys = await derive(key, name);
		const ciphertext = decode(item.ciphertext, 43, 44);
		await authenticate(keys.mac, item.mac, ciphertext);
		const plaintext = await crypto.subtle.decrypt(counter(decode(item.iv, 16)), keys.aes, ciphertext);
		return base64(decode(decoder.decode(plaintext), 32));
	};
	const [master, selfSigning, userSigning, backup, hydration] = await Promise.all([
		decrypt(names.master),
		decrypt(names.selfSigning),
		decrypt(names.userSigning),
		decrypt(names.backup),
		Object.hasOwn(accountData, names.hydration) ? decrypt(names.hydration) : undefined,
	]);
	return { master, selfSigning, userSigning, backup, hydration };
}

export async function verifySeeds(seeds: Seeds, userId: string, keys: Json): Promise<void> {
	// Only the browser recovery flow can load this ESM-only verifier; CommonJS clients also import this module.
	const { getPublicKeyAsync, verifyAsync } = await import('@noble/ed25519');
	const verify = async (usage: string, seed: string, master?: { id: string; key: Uint8Array }) => {
		const entry = object(object(keys[`${usage}_keys`])[userId]);
		const publicKeys = object(entry.keys);
		const key = await getPublicKeyAsync(decode(seed, 32));
		const expected = base64(key);
		const id = `ed25519:${expected}`;
		if (
			entry.user_id !== userId ||
			!Array.isArray(entry.usage) ||
			entry.usage.length !== 1 ||
			entry.usage[0] !== usage ||
			Object.keys(publicKeys).length !== 1 ||
			publicKeys[id] !== expected ||
			Object.keys(entry).some((field) => !['keys', 'usage', 'user_id', 'signatures', 'unsigned'].includes(field))
		) {
			throw new Error('Matrix signing keys do not match this account');
		}
		if (master) {
			const signature = object(object(entry.signatures)[userId])[master.id];
			// These fixed fields are in Matrix canonical JSON order; signatures and unsigned are excluded.
			const message = encoder.encode(JSON.stringify({ keys: publicKeys, usage: entry.usage, user_id: userId }));
			if (!(await verifyAsync(decode(signature, 64), message, master.key, { zip215: false }))) {
				throw new Error('Invalid Matrix cross-signing signature');
			}
		}
		return { id, key };
	};
	const master = await verify('master', seeds.master);
	await Promise.all([verify('self_signing', seeds.selfSigning, master), verify('user_signing', seeds.userSigning, master)]);
}
