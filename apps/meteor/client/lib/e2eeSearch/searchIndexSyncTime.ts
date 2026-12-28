const syncTimeKeyPrefix = 'E2EESearch_SyncedAt_v2_';

/**
 * The time of the last catch-up of every room of the user's index on this device. `namespace` is the server of the
 * index: the servers under the paths of one origin share the local storage.
 */
export const createSearchIndexSyncTimeStore = (namespace: string, getUserId: () => string | undefined) => {
	const keyOf = (userId: string) => `${syncTimeKeyPrefix}${JSON.stringify([namespace, userId])}`;
	const roomsKeyOf = (userId: string) => `${syncTimeKeyPrefix}${JSON.stringify([namespace, userId, 'rooms'])}`;
	return {
		read(): number | undefined {
			const userId = getUserId();
			if (!userId) return undefined;
			try {
				const value = Number(window.localStorage.getItem(keyOf(userId)));
				return Number.isFinite(value) && value > 0 ? value : undefined;
			} catch {
				return undefined;
			}
		},
		write(at: number): void {
			const userId = getUserId();
			if (!userId) return;
			try {
				window.localStorage.setItem(keyOf(userId), String(at));
			} catch {
				// The next open reads no time and indexes the rooms again.
			}
		},
		readRooms(): Record<string, number> {
			const userId = getUserId();
			if (!userId) return {};
			try {
				const value: unknown = JSON.parse(window.localStorage.getItem(roomsKeyOf(userId)) ?? '{}');
				if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
				return Object.fromEntries(Object.entries(value).filter(([, at]) => typeof at === 'number' && Number.isFinite(at)));
			} catch {
				return {};
			}
		},
		/** Returns false when the times were not saved. */
		writeRooms(rooms: Record<string, number>): boolean {
			const userId = getUserId();
			if (!userId) return false;
			try {
				window.localStorage.setItem(roomsKeyOf(userId), JSON.stringify(rooms));
				return true;
			} catch {
				return false;
			}
		},
	};
};

const isKeptAtLogout = (key: string, value: string | null) => key.startsWith(syncTimeKeyPrefix) && value !== null;

/**
 * Clears the local storage of this page, but keeps the catch-up times: the sealed index stays on the device after a
 * logout, and its catch-up time must stay with it.
 */
export const clearLocalStorageKeepingSearchIndexSyncTimes = (): void => {
	const removed: string[] = [];
	try {
		for (let i = 0; i < window.localStorage.length; i++) {
			const key = window.localStorage.key(i);
			if (key !== null && !isKeptAtLogout(key, window.localStorage.getItem(key))) removed.push(key);
		}
	} catch {
		// A local storage that cannot be read is cleared, catch-up times included: the next open indexes the rooms again.
		try {
			window.localStorage.clear();
		} catch {
			// Nothing can be removed.
		}
		return;
	}
	for (const key of removed) {
		try {
			window.localStorage.removeItem(key);
		} catch {
			// The next key can still go.
		}
	}
};
