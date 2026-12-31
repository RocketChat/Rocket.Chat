import type { E2EESearchSettings, ISearchIndexBackend } from '@rocket.chat/desktop-api';

import { createSearchIndexSettingsStore } from './searchIndexSettings';

const settingsOf = (rooms: string[], enabled = true): E2EESearchSettings => ({
	enabled,
	rooms,
	backfillMonths: 12,
	maxMessagesPerRoom: 0,
	pageSize: 100,
	pauseSeconds: 12,
	backoffMinSeconds: 10,
	backoffMaxSeconds: 600,
});

const deferred = <T>() => {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

describe('createSearchIndexSettingsStore', () => {
	it('stays off with a desktop app that has no settings', async () => {
		const store = createSearchIndexSettingsStore({ getBackend: () => ({}) as ISearchIndexBackend });

		store.load('u1');
		await store.whenLoaded();

		expect(store.get()).toBeUndefined();
		await expect(store.indexRoom('r1')).resolves.toBe(false);
	});

	it('keeps the settings of the last user when the load of a previous user ends later', async () => {
		const first = deferred<E2EESearchSettings>();
		const backend = {
			getSettings: jest.fn((userId: string) => (userId === 'u1' ? first.promise : Promise.resolve(settingsOf(['r2'])))),
		} as unknown as ISearchIndexBackend;
		const store = createSearchIndexSettingsStore({ getBackend: () => backend });

		store.load('u1');
		store.load('u2');
		await store.whenLoaded();
		first.resolve(settingsOf(['r1']));
		await first.promise;

		expect(store.get()?.rooms).toEqual(['r2']);
	});

	describe('a load from before a logout and a new login of the same user', () => {
		const setup = () => {
			const requests: Array<ReturnType<typeof deferred<E2EESearchSettings>>> = [];
			const unsubscribes: jest.Mock[] = [];
			const getSettings = jest.fn((_userId: string) => {
				const request = deferred<E2EESearchSettings>();
				requests.push(request);
				return request.promise;
			});
			const indexRoom = jest.fn<Promise<E2EESearchSettings>, [string]>();
			const backend = {
				getSettings,
				onSettingsChange: () => {
					const unsubscribe = jest.fn();
					unsubscribes.push(unsubscribe);
					return unsubscribe;
				},
				indexRoom,
			} as unknown as ISearchIndexBackend;
			const store = createSearchIndexSettingsStore({ getBackend: () => backend });
			store.load('u1');
			store.load(undefined);
			store.load('u1');
			const [before, after] = requests;
			return { getSettings, indexRoom, store, before, after, unsubscribes };
		};

		it('does not discard the settings of the new login when it fails later', async () => {
			jest.useFakeTimers();
			try {
				const { getSettings, store, before, after } = setup();

				before.reject(new Error('closed'));
				await jest.advanceTimersByTimeAsync(0);
				after.resolve(settingsOf(['r2']));
				await jest.advanceTimersByTimeAsync(0);

				expect(store.get()?.rooms).toEqual(['r2']);
				await jest.advanceTimersByTimeAsync(300_000);
				expect(getSettings).toHaveBeenCalledTimes(2);
			} finally {
				jest.useRealTimers();
			}
		});

		it('does not replace the settings of the new login, or its change listener, when it succeeds later', async () => {
			const { store, before, after, unsubscribes } = setup();

			after.resolve(settingsOf(['r2']));
			await after.promise;
			before.resolve(settingsOf(['r1']));
			await before.promise;
			await Promise.resolve();
			store.load(undefined);

			expect(unsubscribes).toHaveLength(1);
			expect(unsubscribes[0]).toHaveBeenCalledTimes(1);
		});

		it('does not apply the settings that an indexRoom call from before returns', async () => {
			const { getSettings, indexRoom, store, before, after } = setup();
			before.resolve(settingsOf([]));
			after.resolve(settingsOf([]));
			await after.promise;
			await Promise.resolve();

			const added = deferred<E2EESearchSettings>();
			indexRoom.mockReturnValueOnce(added.promise);
			const indexing = store.indexRoom('r1');
			store.load(undefined);
			getSettings.mockResolvedValueOnce(settingsOf(['r2']));
			store.load('u1');
			await store.whenLoaded();
			added.resolve(settingsOf(['r1']));
			await indexing;

			expect(store.get()?.rooms).toEqual(['r2']);
		});
	});

	it('follows the changes of the loaded user only, and stops at a logout', async () => {
		let change: (settings: E2EESearchSettings) => void = () => undefined;
		const unsubscribe = jest.fn();
		const backend = {
			getSettings: async () => settingsOf([]),
			onSettingsChange: (listener: typeof change) => {
				change = listener;
				return unsubscribe;
			},
		} as unknown as ISearchIndexBackend;
		const store = createSearchIndexSettingsStore({ getBackend: () => backend });
		const listener = jest.fn();
		store.subscribe(listener);

		store.load('u1');
		await store.whenLoaded();
		change(settingsOf(['r1'], false));

		expect(store.get()).toEqual(settingsOf(['r1'], false));
		expect(listener).toHaveBeenCalledTimes(2);

		store.load(undefined);
		change(settingsOf(['r9']));

		expect(unsubscribe).toHaveBeenCalledTimes(1);
		expect(store.get()).toBeUndefined();
	});

	it('reports a refused open of the desktop settings instead of leaving the rejection unhandled', async () => {
		const refusal = new Error('no user gesture');
		const openSettings = jest.fn().mockRejectedValue(refusal);
		const onError = jest.fn();
		const store = createSearchIndexSettingsStore({ getBackend: () => ({ openSettings }) as unknown as ISearchIndexBackend, onError });

		store.openSettings();
		await Promise.resolve();

		expect(openSettings).toHaveBeenCalledTimes(1);
		expect(onError).toHaveBeenCalledWith(refusal);
	});

	it('loads again for the same user after a failed load', async () => {
		const getSettings = jest.fn().mockRejectedValueOnce(new Error('E2EE search index is not available')).mockResolvedValue(settingsOf([]));
		const onError = jest.fn();
		const store = createSearchIndexSettingsStore({ getBackend: () => ({ getSettings }) as unknown as ISearchIndexBackend, onError });

		store.load('u1');
		await store.whenLoaded();
		store.load('u1');
		await store.whenLoaded();

		expect(onError).toHaveBeenCalledTimes(1);
		expect(store.get()?.enabled).toBe(true);
	});

	describe('retrying a failed load', () => {
		const failure = () => new Error('E2EE search index is not available');
		const createStore = (getSettings: jest.Mock) =>
			createSearchIndexSettingsStore({ getBackend: () => ({ getSettings }) as unknown as ISearchIndexBackend });

		beforeEach(() => {
			jest.useFakeTimers();
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		it('loads the same user again after 30 seconds', async () => {
			const getSettings = jest.fn().mockRejectedValueOnce(failure()).mockResolvedValue(settingsOf([]));
			const store = createStore(getSettings);

			store.load('u1');
			await store.whenLoaded();
			jest.advanceTimersByTime(29_999);
			expect(getSettings).toHaveBeenCalledTimes(1);

			jest.advanceTimersByTime(1);
			await store.whenLoaded();

			expect(getSettings).toHaveBeenCalledTimes(2);
			expect(store.get()?.enabled).toBe(true);
		});

		it('does not load again when the user logs out before the retry', async () => {
			const getSettings = jest.fn().mockRejectedValue(failure());
			const store = createStore(getSettings);

			store.load('u1');
			await store.whenLoaded();
			store.load(undefined);
			jest.advanceTimersByTime(30_000);
			await store.whenLoaded();

			expect(getSettings).toHaveBeenCalledTimes(1);
		});

		it('doubles the delay on each failure, up to 5 minutes', async () => {
			const getSettings = jest.fn().mockRejectedValue(failure());
			const store = createStore(getSettings);

			store.load('u1');
			await store.whenLoaded();
			for (const [index, delay] of [30_000, 60_000, 120_000, 240_000, 300_000, 300_000].entries()) {
				jest.advanceTimersByTime(delay - 1);
				expect(getSettings).toHaveBeenCalledTimes(index + 1);

				jest.advanceTimersByTime(1);
				await store.whenLoaded();
				expect(getSettings).toHaveBeenCalledTimes(index + 2);
			}
		});

		it('starts the delay at 30 seconds again after a successful load', async () => {
			const getSettings = jest
				.fn()
				.mockRejectedValueOnce(failure())
				.mockRejectedValueOnce(failure())
				.mockResolvedValueOnce(settingsOf([]))
				.mockRejectedValueOnce(failure())
				.mockResolvedValue(settingsOf([]));
			const store = createStore(getSettings);

			store.load('u1');
			await store.whenLoaded();
			jest.advanceTimersByTime(30_000);
			await store.whenLoaded();
			jest.advanceTimersByTime(60_000);
			await store.whenLoaded();
			store.load(undefined);
			store.load('u1');
			await store.whenLoaded();
			jest.advanceTimersByTime(30_000);
			await store.whenLoaded();

			expect(getSettings).toHaveBeenCalledTimes(5);
			expect(store.get()?.enabled).toBe(true);
		});
	});
});
