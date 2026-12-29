import { markMatrixUse } from './MatrixUse.js';

export class MatrixLocalKeysError extends Error {
	constructor() {
		super('Matrix device keys missing or changed');
	}
}

// Rust creates an account if none exists. Check the SDK's core/account key without reading the private key material.
export async function requireMatrixAccount(store: string): Promise<void> {
	const { promise, resolve, reject } = Promise.withResolvers<boolean>();
	const open = indexedDB.open(`${store}::matrix-sdk-crypto`);
	open.onupgradeneeded = () => {
		open.transaction?.abort();
		resolve(false);
	};
	open.onerror = () => reject(open.error);
	open.onsuccess = () => {
		const db = open.result;
		try {
			if (!db.objectStoreNames.contains('core')) return resolve(false);
			const tx = db.transaction('core');
			const account = tx.objectStore('core').getKey('account');
			tx.oncomplete = () => resolve(account.result !== undefined);
			tx.onabort = () => reject(tx.error);
		} catch (error) {
			reject(error);
		} finally {
			db.close();
		}
	};
	if (!(await promise)) {
		markMatrixUse(store);
		throw new MatrixLocalKeysError();
	}
}
