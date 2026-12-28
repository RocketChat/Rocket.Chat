import type { E2EESearchRoomInfo, E2EESearchSettings, ISearchIndexBackend } from '@rocket.chat/desktop-api';

type SearchIndexSettingsStoreOptions = {
	getBackend: () => ISearchIndexBackend | undefined;
	onError?: (error: unknown) => void;
};

export type SearchIndexSettingsStore = {
	/** The settings of the loaded user, or `undefined` before they loaded, after a logout, or with no desktop settings. */
	get(): E2EESearchSettings | undefined;
	/** Loads the settings of the user from the desktop app. Calling it again for the same user does nothing, unless the last load failed, which is then retried with a backoff. */
	load(userId: string | undefined): void;
	/** Resolves when the last load has settled. Specs use it. */
	whenLoaded(): Promise<void>;
	/** Calls the listener each time `get` changes, with the settings before the change. Returns the function that removes it. */
	subscribe(listener: (previous: E2EESearchSettings | undefined) => void): () => void;
	/** Adds the room to the indexed rooms. Returns false when the desktop app did not add it. */
	indexRoom(rid: string): Promise<boolean>;
	/** Sends the user's encrypted rooms to the desktop app when the list changed since the last send. */
	setRoomNames(rooms: E2EESearchRoomInfo[]): void;
	openSettings(): void;
};

/** Retries a failed settings load, so the local search recovers without a page reload. */
const RETRY_INITIAL_DELAY_MS = 30_000;
const RETRY_MAX_DELAY_MS = 300_000;

/** The user's local search settings, which the desktop app owns. While they are not loaded, the local search is off. */
export const createSearchIndexSettingsStore = ({
	getBackend,
	onError = () => undefined,
}: SearchIndexSettingsStoreOptions): SearchIndexSettingsStore => {
	let userId: string | undefined;
	/** Counts the loads, so a request of an earlier login never changes the state of the current one. */
	let attempt = 0;
	let settings: E2EESearchSettings | undefined;
	let loaded = false;
	let unsubscribeChanges: (() => void) | undefined;
	let loading: Promise<void> = Promise.resolve();
	let pendingRoomNames: E2EESearchRoomInfo[] | undefined;
	let sentRoomNames: string | undefined;
	const listeners = new Set<(previous: E2EESearchSettings | undefined) => void>();
	let retryTimer: ReturnType<typeof setTimeout> | undefined;
	let retryDelayMs = RETRY_INITIAL_DELAY_MS;

	const set = (next: E2EESearchSettings | undefined) => {
		const previous = settings;
		if (previous === next) return;
		settings = next;
		for (const listener of [...listeners]) listener(previous);
	};

	const sendRoomNames = () => {
		const backend = getBackend();
		if (!loaded || !pendingRoomNames || !backend?.setRoomNames) return;
		const key = JSON.stringify(pendingRoomNames);
		if (key === sentRoomNames) return;
		sentRoomNames = key;
		backend.setRoomNames(pendingRoomNames).catch((error) => {
			sentRoomNames = undefined;
			onError(error);
		});
	};

	const load = (nextUserId: string | undefined) => {
		clearTimeout(retryTimer);
		retryTimer = undefined;
		if (nextUserId === userId) return;
		userId = nextUserId;
		const current = ++attempt;
		loaded = false;
		sentRoomNames = undefined;
		unsubscribeChanges?.();
		unsubscribeChanges = undefined;
		set(undefined);
		const backend = getBackend();
		if (!nextUserId || !backend?.getSettings) return;
		loading = backend.getSettings(nextUserId).then(
			(value) => {
				if (attempt !== current) return;
				loaded = true;
				retryDelayMs = RETRY_INITIAL_DELAY_MS;
				unsubscribeChanges = backend.onSettingsChange?.((changed) => {
					if (attempt === current) set(changed);
				});
				set(value);
				sendRoomNames();
			},
			(error) => {
				if (attempt === current) {
					userId = undefined;
					retryTimer = setTimeout(() => load(nextUserId), retryDelayMs);
					retryDelayMs = Math.min(retryDelayMs * 2, RETRY_MAX_DELAY_MS);
				}
				onError(error);
			},
		);
	};

	return {
		get: () => settings,
		load,
		whenLoaded: () => loading,
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		async indexRoom(rid) {
			const backend = getBackend();
			if (!loaded || !backend?.indexRoom) return false;
			const forLoad = attempt;
			try {
				const next = await backend.indexRoom(rid);
				if (attempt === forLoad) set(next);
				return next.rooms.includes(rid);
			} catch (error) {
				onError(error);
				return false;
			}
		},
		setRoomNames(rooms) {
			pendingRoomNames = rooms;
			sendRoomNames();
		},
		// The desktop app refuses the call without a user gesture, so it runs at once in the click handler.
		openSettings: () => void getBackend()?.openSettings?.()?.catch(onError),
	};
};
