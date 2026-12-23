const syncTimeKeyPrefix = 'E2EESearch_SyncedAt_v2_';

/**
 * The time of the last catch-up of every room of the user's index on this device. `namespace` is the server of the
 * index: the servers under the paths of one origin share the local storage.
 */
export const createSearchIndexSyncTimeStore = (namespace: string, getUserId: () => string | undefined) => {
	const keyOf = (userId: string) => `${syncTimeKeyPrefix}${JSON.stringify([namespace, userId])}`;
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
	};
};

export const isSearchIndexSyncTimeKey = (key: string): boolean => key.startsWith(syncTimeKeyPrefix);
