import type { DeviceOperations } from './MatrixRequest.js';

type Vault = DeviceOperations['setupRecovery']['body'];
export type Backup = Vault['backup'];
export type Receipt = DeviceOperations['backupKeys']['result'];
type Wrapped = { iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer };
export type Setup = { phase: 'setup'; body: Vault; wrapped: Wrapped };
export type Rotation = {
	body: DeviceOperations['beginRotation']['body'];
	wrapped: Wrapped;
} & ({ phase: 'preparing' } | { phase: 'ready' | 'committing'; receipt: Receipt });
type Journal = Setup | Rotation;

const encoder = new TextEncoder();

// A journal alone must not disclose a recovery code. Bind it to this device and signing identity.
export async function journalKey(master: string, device: string) {
	const seed = Uint8Array.from(atob(master), (c) => c.charCodeAt(0));
	const material = await crypto.subtle.importKey('raw', seed, 'HKDF', false, ['deriveKey']);
	seed.fill(0);
	return crypto.subtle.deriveKey(
		{ name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(device), info: encoder.encode('org.rocket.chat.matrix.recovery-journal.v1') },
		material,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt'],
	);
}

export async function wrapJournal(key: CryptoKey, body: Vault, secret: string): Promise<Wrapped> {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const additionalData = encoder.encode(JSON.stringify(body));
	const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, encoder.encode(secret));
	return { iv, ciphertext };
}

export async function unwrapJournal(key: CryptoKey, { body, wrapped }: Journal): Promise<string> {
	const additionalData = encoder.encode(JSON.stringify(body));
	const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: wrapped.iv, additionalData }, key, wrapped.ciphertext);
	return new TextDecoder().decode(plaintext);
}

// Do not let a late response from another tab resurrect a cancelled stage or overwrite a confirmation.
export function recoveryJournal(store: string, value?: Journal | null, expected?: Journal): Promise<Journal | undefined> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open('rc-matrix-recovery', 1);
		open.onupgradeneeded = () => open.result.createObjectStore('pending');
		open.onerror = () => reject(new Error('Cannot open Matrix recovery journal', { cause: open.error }));
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction('pending', value === undefined ? 'readonly' : 'readwrite', { durability: 'strict' });
			const pending = tx.objectStore('pending');
			const read = pending.get(store);
			read.onsuccess = () => {
				if (value === undefined) return;
				const prior: Journal | undefined = read.result;
				if ((expected || value) && (prior?.body.backup.version !== expected?.body.backup.version || prior?.phase !== expected?.phase)) {
					tx.abort();
					return;
				}
				if (value === null) pending.delete(store);
				else pending.put(value, store);
			};
			tx.oncomplete = () => resolve(read.result);
			tx.onabort = () => reject(new Error('Matrix recovery journal changed or unavailable', { cause: tx.error }));
			db.close();
		};
	});
}
