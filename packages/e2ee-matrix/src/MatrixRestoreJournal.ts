type Intent = { version: string; fingerprint: string; approval?: boolean };

function transaction<T>(mode: IDBTransactionMode, work: (pending: IDBObjectStore) => () => T): Promise<T> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open('rc-matrix-restores', 1);
		open.onupgradeneeded = () => open.result.createObjectStore('pending');
		open.onerror = () => reject(new Error('Cannot open Matrix restore journal', { cause: open.error }));
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction('pending', mode, { durability: 'strict' });
			const result = work(tx.objectStore('pending'));
			tx.oncomplete = () => resolve(result());
			tx.onabort = () => reject(new Error('Matrix restore journal changed or unavailable', { cause: tx.error }));
			db.close();
		};
	});
}

// A restore may finish after another tab has replaced the backup. Never clear that tab's work.
export function restoreIntent(store: string, value?: Intent | null, expected?: Intent): Promise<Intent | undefined> {
	return transaction(value === undefined ? 'readonly' : 'readwrite', (pending) => {
		const read: IDBRequest<Intent | undefined> = pending.get(store);
		read.onsuccess = () => {
			if (expected && (read.result?.version !== expected.version || read.result.fingerprint !== expected.fingerprint)) {
				pending.transaction.abort();
				return;
			}
			if (value === null) pending.delete(store);
			else if (value) pending.put(value, store);
		};
		return () => read.result;
	});
}

// A local interruption is a review hint, never permission to resume a different login or revoke it.
export function interruptedRestores(userId: string): Promise<Map<string, Intent>> {
	const prefix = `rc-matrix:${JSON.stringify([userId]).slice(0, -1)},`;
	return transaction('readonly', (pending) => {
		const intents = new Map<string, Intent>();
		const read = pending.openCursor(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
		read.onsuccess = () => {
			const cursor = read.result;
			if (!cursor) return;
			intents.set(cursor.key as string, cursor.value);
			cursor.continue();
		};
		return () => intents;
	});
}
