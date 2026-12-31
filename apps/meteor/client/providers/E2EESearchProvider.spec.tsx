import type { ISearchIndexBackend } from '@rocket.chat/desktop-api';
import {
	useE2EESearchActions,
	useE2EESearchIndex,
	useE2EESearchIndexVersion,
	useE2EESearchMessageAuthor,
	useE2EESearchProgress,
	useE2EESearchSettings,
	useE2EESearchStatus,
} from '@rocket.chat/ui-contexts';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { createFakeSearchIndexBackend } from '../../tests/mocks/client/fakeSearchIndexBackend';
import E2EESearchProvider from './E2EESearchProvider';

const mockListeners = new Set<() => void>();
const mockNotify = () => mockListeners.forEach((listener) => listener());
const mockSubscribe = (listener: () => void) => {
	mockListeners.add(listener);
	return () => mockListeners.delete(listener);
};

const mockHost = {
	status: 'closed' as string,
	settings: undefined as { enabled: boolean; rooms: string[] } | undefined,
	progress: undefined as object | undefined,
	version: 0,
	backend: undefined as ISearchIndexBackend | undefined,
	/** False while the runtime keeps the open index out of the search (an out-of-date index that is not emptied yet). */
	searchable: true,
	desktopBackend: undefined as object | undefined,
	users: [] as { _id: string; username: string }[],
	messages: new Map<string, { _id: string; rid: string; u: { _id: string; username: string } }>(),
	indexRoom: jest.fn(async (_rid: string) => true),
	openSettings: jest.fn(),
	requestRoomCatchUp: jest.fn(),
};

jest.mock('../lib/e2ee/rocketchat.e2e', () => ({
	e2eSearchIndexSession: {
		getStatus: () => mockHost.status,
		subscribeToStatus: (listener: () => void) => mockSubscribe(listener),
		getActiveBackend: () => mockHost.backend,
		subscribe: (listener: () => void) => mockSubscribe(listener),
	},
	e2eSearchIndexSettings: {
		get: () => mockHost.settings,
		subscribe: (listener: () => void) => mockSubscribe(listener),
		openSettings: () => mockHost.openSettings(),
	},
	e2eSearchIndexRuntime: {
		getProgress: () => mockHost.progress,
		getSearchableBackend: () => (mockHost.searchable ? mockHost.backend : undefined),
		getRoomBackfill: () => 'skipped',
		subscribe: (listener: () => void) => mockSubscribe(listener),
		requestRoomCatchUp: (rid: string) => mockHost.requestRoomCatchUp(rid),
	},
	e2eSearchIndexWriter: {
		getVersion: () => mockHost.version,
		subscribe: (listener: () => void) => mockSubscribe(listener),
	},
	startIndexingSearchRoom: (rid: string) => mockHost.indexRoom(rid),
}));

jest.mock('../lib/e2eeSearch/desktopSearchIndexBackend', () => ({
	getSearchIndexBackend: () => mockHost.desktopBackend,
}));

jest.mock('../stores', () => ({
	Users: { state: { find: (predicate: (user: { _id: string; username: string }) => boolean) => mockHost.users.find(predicate) } },
	Messages: {
		state: {
			get: (id: string) => mockHost.messages.get(id),
			find: (predicate: (message: { _id: string; rid: string; u: { _id: string; username: string } }) => boolean) =>
				[...mockHost.messages.values()].find(predicate),
		},
		useStore: { subscribe: (listener: () => void) => mockSubscribe(listener) },
	},
}));

const wrapper = ({ children }: { children?: ReactNode }) => <E2EESearchProvider>{children}</E2EESearchProvider>;

afterEach(() => {
	Object.assign(mockHost, {
		status: 'closed',
		settings: undefined,
		progress: undefined,
		version: 0,
		backend: undefined,
		searchable: true,
		desktopBackend: undefined,
	});
	mockHost.users = [];
	mockHost.messages.clear();
	jest.clearAllMocks();
});

describe('E2EESearchProvider', () => {
	it('keeps the feature off without a provider', () => {
		const { result } = renderHook(() => ({
			status: useE2EESearchStatus(),
			settings: useE2EESearchSettings(),
			progress: useE2EESearchProgress(),
			version: useE2EESearchIndexVersion(),
			index: useE2EESearchIndex(),
			actions: useE2EESearchActions(),
			author: useE2EESearchMessageAuthor('m1'),
		}));

		expect(result.current).toMatchObject({
			status: 'closed',
			settings: undefined,
			progress: undefined,
			version: 0,
			index: undefined,
			author: undefined,
			actions: { available: false, canIndexRoom: false },
		});
	});

	it('exposes the status, the settings, the progress and the version of the index, and follows their changes', () => {
		const { result } = renderHook(
			() => ({
				status: useE2EESearchStatus(),
				settings: useE2EESearchSettings(),
				progress: useE2EESearchProgress(),
				version: useE2EESearchIndexVersion(),
			}),
			{ wrapper },
		);
		expect(result.current).toEqual({ status: 'closed', settings: undefined, progress: undefined, version: 0 });

		mockHost.status = 'open';
		mockHost.settings = { enabled: true, rooms: ['r1'] };
		mockHost.progress = { status: 'indexing' };
		mockHost.version = 3;
		act(() => mockNotify());

		expect(result.current).toEqual({
			status: 'open',
			settings: { enabled: true, rooms: ['r1'] },
			progress: { status: 'indexing' },
			version: 3,
		});
	});

	it('offers the actions of the host, and tells whether the desktop app can index a room from the search', async () => {
		mockHost.desktopBackend = { indexRoom: jest.fn() };
		const { result } = renderHook(() => useE2EESearchActions(), { wrapper });

		expect(result.current).toMatchObject({ available: true, canIndexRoom: true });
		await expect(result.current.indexRoom('r1')).resolves.toBe(true);
		result.current.openSettings();
		result.current.requestRoomCatchUp('r1');

		expect(mockHost.indexRoom).toHaveBeenCalledWith('r1');
		expect(mockHost.openSettings).toHaveBeenCalledTimes(1);
		expect(mockHost.requestRoomCatchUp).toHaveBeenCalledWith('r1');
	});

	it('cannot index a room from the search with a desktop app that only has the settings for it', () => {
		mockHost.desktopBackend = {};
		const { result } = renderHook(() => useE2EESearchActions(), { wrapper });

		expect(result.current).toMatchObject({ available: true, canIndexRoom: false });
	});

	describe('index', () => {
		it('is undefined while no index is open', () => {
			const { result } = renderHook(() => useE2EESearchIndex(), { wrapper });

			expect(result.current).toBeUndefined();
		});

		it('is undefined while the open index can still find deleted messages, and the index once it is emptied', () => {
			mockHost.backend = createFakeSearchIndexBackend();
			mockHost.searchable = false;
			const { result } = renderHook(() => useE2EESearchIndex(), { wrapper });
			expect(result.current).toBeUndefined();

			mockHost.searchable = true;
			act(() => mockNotify());
			expect(result.current).toBeDefined();
		});

		it('is the same object on each render of an open index, and a new one for the next open', async () => {
			const first = createFakeSearchIndexBackend();
			mockHost.backend = first;
			const { result, rerender } = renderHook(() => useE2EESearchIndex(), { wrapper });
			const index = result.current;
			expect(index).toBeDefined();

			rerender();
			act(() => mockNotify());
			expect(result.current).toBe(index);

			mockHost.backend = createFakeSearchIndexBackend();
			act(() => mockNotify());
			expect(result.current).not.toBe(index);
			expect(result.current?.id).not.toBe(index?.id);
		});

		it('searches the open index, and finds the user of a `from:` filter in the data that the client has loaded', async () => {
			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u-self' });
			jest.spyOn(backend, 'searchRecentPage');
			mockHost.backend = backend;
			mockHost.users = [{ _id: 'u-bob', username: 'bob' }];
			const { result } = renderHook(() => useE2EESearchIndex(), { wrapper });

			await result.current?.search({ searchText: 'from:bob', rid: 'r1', limit: 10 });

			expect(backend.searchRecentPage).toHaveBeenCalledWith(expect.objectContaining({ rid: 'r1', uid: 'u-bob' }));
		});

		it('finds the user of a `from:` filter in the messages of the room when the user is not loaded', async () => {
			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u-self' });
			jest.spyOn(backend, 'searchRecentPage');
			mockHost.backend = backend;
			mockHost.messages.set('m1', { _id: 'm1', rid: 'r1', u: { _id: 'u-carol', username: 'Carol' } });
			const { result } = renderHook(() => useE2EESearchIndex(), { wrapper });

			await result.current?.search({ searchText: 'from:carol', rid: 'r1', limit: 10 });

			expect(backend.searchRecentPage).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u-carol' }));
		});

		it('reads the coverage of a room from its backfill state', async () => {
			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u-self' });
			await backend.setRoomState('r1', { backfillDone: true, limitedSince: 5 });
			mockHost.backend = backend;
			const { result } = renderHook(() => useE2EESearchIndex(), { wrapper });

			await expect(result.current?.getRoomCoverage('r1')).resolves.toEqual({ done: true, limitedSince: 5 });
		});

		it('tells what the current run does with a room whose history is not indexed', async () => {
			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u-self' });
			mockHost.backend = backend;
			const { result } = renderHook(() => useE2EESearchIndex(), { wrapper });

			await expect(result.current?.getRoomCoverage('r1')).resolves.toEqual({ done: false, backfill: 'skipped' });
		});
	});

	describe('author of a loaded message', () => {
		it('is the sender of the message that the client has loaded', () => {
			mockHost.messages.set('m1', { _id: 'm1', rid: 'r1', u: { _id: 'u-bob', username: 'bob' } });
			const { result } = renderHook(() => useE2EESearchMessageAuthor('m1'), { wrapper });

			expect(result.current).toEqual({ _id: 'u-bob', username: 'bob' });
		});

		it('is undefined for a message that is not loaded', () => {
			const { result } = renderHook(() => useE2EESearchMessageAuthor('missing'), { wrapper });

			expect(result.current).toBeUndefined();
		});
	});
});
