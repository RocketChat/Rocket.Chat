import { retireOutbox } from './MatrixOutboxJournal.js';
import { recoveryJournal } from './MatrixRecoveryJournal.js';
import { restoreIntent } from './MatrixRestoreJournal.js';
import type { Seeds } from './MatrixSecrets.js';

export const matrixOwnerLock = (deviceId: string) => `rc-matrix:owner:${deviceId}`;
export const matrixResetLock = (deviceId: string) => `rc-matrix:reset:${deviceId}`;

type Pending = { master: string; seeds: Seeds; startedAt?: number };

// A cancelled step-up must leave the live Rust identity intact. A lost HTTP response must not strand the new one.
export async function resetJournal(store: string, value?: Pending | null): Promise<Pending | undefined> {
	const { promise, resolve, reject } = Promise.withResolvers<Pending | undefined>();
	const open = indexedDB.open('rc-matrix-reset', 1);
	open.onupgradeneeded = () => open.result.createObjectStore('pending');
	open.onerror = () => reject(new Error('Cannot open Matrix identity journal', { cause: open.error }));
	open.onsuccess = () => {
		const db = open.result;
		const tx = db.transaction('pending', value === undefined ? 'readonly' : 'readwrite');
		const pending = tx.objectStore('pending');
		const read = value === undefined ? pending.get(store) : undefined;
		if (value === null) pending.delete(store);
		else if (value) pending.put(value, store);
		tx.oncomplete = () => resolve(read?.result);
		tx.onabort = () => reject(new Error('Cannot update Matrix identity journal', { cause: tx.error }));
		db.close();
	};
	return promise;
}

function deleteDatabase(name: string): Promise<void> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.deleteDatabase(name);
		request.onsuccess = () => resolve();
		request.onerror = () => reject(new Error('Cannot delete Matrix crypto store', { cause: request.error }));
	});
}

// A retired login can never resume. Do not touch another login's journals or Rocket.Chat's native keys.
export async function clearMatrixLogin(userId: string, deviceId: string): Promise<void> {
	const store = `rc-matrix:${JSON.stringify([userId, deviceId])}`;
	await navigator.locks.request(matrixOwnerLock(deviceId), async () => {
		await Promise.all([
			deleteDatabase(`${store}::matrix-sdk-crypto`),
			deleteDatabase(`${store}::matrix-sdk-crypto-meta`),
			recoveryJournal(store, null),
			restoreIntent(store, null),
			resetJournal(store, null),
			retireOutbox(userId, deviceId),
		]);
		for (const key of Object.keys(localStorage)) {
			if (key.startsWith(`${store}:`)) localStorage.removeItem(key);
		}
	});
}
