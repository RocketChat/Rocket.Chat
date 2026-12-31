import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { ChatContext } from '../../contexts/ChatContext';
import type { ComposerPopupOption } from '../../contexts/ComposerPopupContext';
import { useComposerBoxPopup } from './useComposerBoxPopup';
import type * as PopupQueriesModule from './useComposerBoxPopupQueries';

const realUseComposerBoxPopupQueries =
	jest.requireActual<typeof PopupQueriesModule>('./useComposerBoxPopupQueries').useComposerBoxPopupQueries;

const mockUseComposerBoxPopupQueries = jest.fn<
	ReturnType<typeof PopupQueriesModule.useComposerBoxPopupQueries>,
	Parameters<typeof PopupQueriesModule.useComposerBoxPopupQueries>
>((...args) => realUseComposerBoxPopupQueries(...args));

jest.mock('./useComposerBoxPopupQueries', () => ({
	useComposerBoxPopupQueries: (...args: Parameters<typeof PopupQueriesModule.useComposerBoxPopupQueries>) =>
		mockUseComposerBoxPopupQueries(...args),
}));

type TestItem = { _id: string; value: string; sort?: number };

type Deferred<T> = {
	promise: Promise<T>;
	resolve: (value: T) => void;
};

const createDeferred = <T,>(): Deferred<T> => {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
};

type PopupQueryTuple = [UseQueryResult<TestItem[]>, UseQueryResult<TestItem[]>];

const makeQueryResult = (overrides: Partial<UseQueryResult<TestItem[]>>) =>
	({
		data: undefined,
		error: null,
		isError: false,
		isPending: false,
		isLoading: false,
		isFetching: false,
		isSuccess: false,
		isPlaceholderData: false,
		status: 'pending',
		...overrides,
	}) as unknown as UseQueryResult<TestItem[]>;

const createEmojiOption = (
	getItemsFromLocal: ComposerPopupOption<TestItem>['getItemsFromLocal'] = async () => [],
	getItemsFromServer: ComposerPopupOption<TestItem>['getItemsFromServer'] = async () => [],
): ComposerPopupOption<TestItem> => ({
	trigger: ':',
	prefix: '',
	suffix: ' ',
	triggerAnywhere: true,
	triggerLength: 2,
	requireNavigationForEnter: true,
	getItemsFromLocal,
	getItemsFromServer,
	getValue: (item) => item.value,
	renderItem: () => null,
});

const renderPopup = (options: ComposerPopupOption<TestItem>[], getText: () => string, replaceText: jest.Mock = jest.fn()) => {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: {
				retry: false,
				staleTime: 0,
			},
		},
	});
	const chat = {
		composer: {
			substring: (start: number, end?: number) => getText().substring(start, end),
			replaceText,
			get selection() {
				const length = getText().length;
				return { start: length, end: length };
			},
		},
	} as unknown as ChatAPI;

	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={queryClient}>
			<ChatContext.Provider value={chat}>{children}</ChatContext.Provider>
		</QueryClientProvider>
	);

	const hook = renderHook(() => useComposerBoxPopup(options), { wrapper });
	const node = document.createElement('textarea');
	let cleanup: (() => void) | void;

	act(() => {
		cleanup = hook.result.current.callbackRef(node);
	});

	const triggerInput = () => {
		act(() => {
			node.dispatchEvent(new Event('input'));
		});
	};

	const dispatchKeyDown = (key: string, which: number, extra: Partial<KeyboardEventInit> = {}) => {
		const event = new KeyboardEvent('keydown', { key, which, keyCode: which, cancelable: true, ...extra });
		act(() => {
			node.dispatchEvent(event);
		});
		return event;
	};

	const dispatchKeyUp = (key: string, which: number) => {
		act(() => {
			node.dispatchEvent(new KeyboardEvent('keyup', { key, which, keyCode: which, cancelable: true }));
		});
	};

	const unmount = () => {
		act(() => {
			cleanup?.();
		});
		hook.unmount();
		queryClient.clear();
	};

	return {
		...hook,
		queryClient,
		triggerInput,
		dispatchKeyDown,
		dispatchKeyUp,
		unmount,
		replaceText,
	};
};

beforeEach(() => {
	mockUseComposerBoxPopupQueries.mockImplementation((...args) => realUseComposerBoxPopupQueries(...args));
});

describe('useComposerBoxPopup Tab fallback with placeholder data', () => {
	const smileItems: TestItem[] = [
		{ _id: ':smile:', value: '😄' },
		{ _id: ':smiley:', value: '😃' },
	];
	const heartItems: TestItem[] = [
		{ _id: ':heart_eyes:', value: '😍', sort: 2 },
		{ _id: ':heart:', value: '❤️', sort: 1 },
	];

	it('does not insert previous-filter local placeholder suggestions on Tab while loading, then inserts the sorted new result once resolved', async () => {
		let queryState: PopupQueryTuple = [
			makeQueryResult({ isSuccess: true, status: 'success', data: smileItems }),
			makeQueryResult({ isSuccess: true, status: 'success', data: [] }),
		];
		mockUseComposerBoxPopupQueries.mockImplementation(() => ({ queries: queryState, suspended: false }));

		let text = ':smile';
		const popup = renderPopup([createEmojiOption()], () => text);

		try {
			popup.triggerInput();
			expect(popup.result.current.filter).toBe('smile');
			expect(popup.result.current.focused).toBeUndefined();

			// Change filter while previous :smile items remain as placeholder data (isPlaceholderData: true)
			queryState = [
				makeQueryResult({ isSuccess: true, isFetching: true, isPlaceholderData: true, status: 'success', data: smileItems }),
				makeQueryResult({ isSuccess: true, status: 'success', data: [] }),
			];
			text = ':heart';
			popup.triggerInput();
			expect(popup.result.current.filter).toBe('heart');
			expect(popup.result.current.items?.[0]?.isPlaceholderData).toBe(true);
			expect(popup.result.current.focused).toBeUndefined();

			// Tab must NOT insert the stale :smile suggestion
			const tabWhilePlaceholder = popup.dispatchKeyDown('Tab', 9);
			expect(tabWhilePlaceholder.defaultPrevented).toBe(false);
			expect(popup.replaceText).not.toHaveBeenCalled();

			// Resolve :heart query and verify Tab selects the lowest-sort current suggestion
			queryState = [
				makeQueryResult({ isSuccess: true, isFetching: false, isPlaceholderData: false, status: 'success', data: heartItems }),
				makeQueryResult({ isSuccess: true, status: 'success', data: [] }),
			];
			popup.rerender();

			const tabAfterResolve = popup.dispatchKeyDown('Tab', 9);
			expect(tabAfterResolve.defaultPrevented).toBe(true);
			expect(popup.replaceText).toHaveBeenCalledWith('❤️ ', { start: 0, end: 6 });
		} finally {
			popup.unmount();
		}
	});

	it('does not insert stale server placeholder suggestions on Tab when the current local query is empty', () => {
		let queryState: PopupQueryTuple = [
			makeQueryResult({ isSuccess: true, status: 'success', data: [] }),
			makeQueryResult({
				isSuccess: true,
				isFetching: true,
				isPlaceholderData: true,
				status: 'success',
				data: [{ _id: ':smile-server:', value: '😄' }],
			}),
		];
		mockUseComposerBoxPopupQueries.mockImplementation(() => ({ queries: queryState, suspended: false }));

		let text = ':heart';
		const popup = renderPopup([createEmojiOption()], () => text);

		try {
			popup.triggerInput();
			expect(popup.result.current.filter).toBe('heart');

			const tabWhileServerPlaceholder = popup.dispatchKeyDown('Tab', 9);
			expect(tabWhileServerPlaceholder.defaultPrevented).toBe(false);
			expect(popup.replaceText).not.toHaveBeenCalled();

			queryState = [
				makeQueryResult({ isSuccess: true, status: 'success', data: [] }),
				makeQueryResult({
					isSuccess: true,
					isPlaceholderData: false,
					status: 'success',
					data: [{ _id: ':heart-server:', value: '❤️' }],
				}),
			];
			popup.rerender();

			const tabAfterServerResolve = popup.dispatchKeyDown('Tab', 9);
			expect(tabAfterServerResolve.defaultPrevented).toBe(true);
			expect(popup.replaceText).toHaveBeenCalledWith('❤️ ', { start: 0, end: 6 });
		} finally {
			popup.unmount();
		}
	});

	it('keeps previous results visible and preserves arrow-key navigation while placeholder data is shown', () => {
		const queryState: PopupQueryTuple = [
			makeQueryResult({ isSuccess: true, isFetching: true, isPlaceholderData: true, status: 'success', data: smileItems }),
			makeQueryResult({ isSuccess: true, status: 'success', data: [] }),
		];
		mockUseComposerBoxPopupQueries.mockImplementation(() => ({ queries: queryState, suspended: false }));

		let text = ':heart';
		const popup = renderPopup([createEmojiOption()], () => text);

		try {
			popup.triggerInput();
			expect(popup.result.current.items?.[0]?.data?.map((item) => item._id)).toEqual([':smile:', ':smiley:']);

			const arrowDown1 = popup.dispatchKeyDown('ArrowDown', 40);
			popup.dispatchKeyUp('ArrowDown', 40);
			expect(arrowDown1.defaultPrevented).toBe(true);
			expect(popup.result.current.focused?._id).toBe(':smile:');

			const arrowDown2 = popup.dispatchKeyDown('ArrowDown', 40);
			popup.dispatchKeyUp('ArrowDown', 40);
			expect(arrowDown2.defaultPrevented).toBe(true);
			expect(popup.result.current.focused?._id).toBe(':smiley:');

			const arrowUp = popup.dispatchKeyDown('ArrowUp', 38);
			popup.dispatchKeyUp('ArrowUp', 38);
			expect(arrowUp.defaultPrevented).toBe(true);
			expect(popup.result.current.focused?._id).toBe(':smile:');
		} finally {
			popup.unmount();
		}
	});

	it('preserves Enter, arrow-key plus Enter, and Tab behavior for current results including background refetches', () => {
		let queryState: PopupQueryTuple = [
			makeQueryResult({ isSuccess: true, isFetching: false, isPlaceholderData: false, status: 'success', data: smileItems }),
			makeQueryResult({ isSuccess: true, status: 'success', data: [] }),
		];
		mockUseComposerBoxPopupQueries.mockImplementation(() => ({ queries: queryState, suspended: false }));

		let text = ':smile';
		const popup = renderPopup([createEmojiOption()], () => text);

		try {
			popup.triggerInput();

			// Enter without explicit navigation does not select
			const enterWithoutNav = popup.dispatchKeyDown('Enter', 13);
			expect(enterWithoutNav.defaultPrevented).toBe(false);
			expect(popup.replaceText).not.toHaveBeenCalled();

			// ArrowDown + Enter selects the explicitly focused item
			popup.dispatchKeyDown('ArrowDown', 40);
			popup.dispatchKeyUp('ArrowDown', 40);
			popup.dispatchKeyDown('ArrowDown', 40);
			popup.dispatchKeyUp('ArrowDown', 40);
			expect(popup.result.current.focused?._id).toBe(':smiley:');

			const enterWithNav = popup.dispatchKeyDown('Enter', 13);
			expect(enterWithNav.defaultPrevented).toBe(true);
			expect(popup.replaceText).toHaveBeenCalledWith('😃 ', { start: 0, end: 6 });
			popup.replaceText.mockClear();

			// Tab during a background refetch of current data (isFetching: true, isPlaceholderData: false) still selects
			queryState = [
				makeQueryResult({ isSuccess: true, isFetching: true, isPlaceholderData: false, status: 'success', data: smileItems }),
				makeQueryResult({ isSuccess: true, status: 'success', data: [] }),
			];
			text = ':smile';
			popup.triggerInput();

			const tabDuringRefetch = popup.dispatchKeyDown('Tab', 9);
			expect(tabDuringRefetch.defaultPrevented).toBe(true);
			expect(popup.replaceText).toHaveBeenCalledWith('😄 ', { start: 0, end: 6 });
		} finally {
			popup.unmount();
		}
	});

	it('does not insert suggestions during initial loading or empty resolved queries, and resumes when results load', () => {
		let queryState: PopupQueryTuple = [
			makeQueryResult({ isPending: true, isLoading: true, isFetching: true, isSuccess: false, isPlaceholderData: false }),
			makeQueryResult({ isPending: true, isSuccess: false, isPlaceholderData: false }),
		];
		mockUseComposerBoxPopupQueries.mockImplementation(() => ({ queries: queryState, suspended: false }));

		let text = ':smile';
		const popup = renderPopup([createEmojiOption()], () => text);

		try {
			popup.triggerInput();
			const tabDuringInitialLoad = popup.dispatchKeyDown('Tab', 9);
			expect(tabDuringInitialLoad.defaultPrevented).toBe(false);
			expect(popup.replaceText).not.toHaveBeenCalled();

			// Empty resolved results
			queryState = [
				makeQueryResult({ isSuccess: true, isPlaceholderData: false, status: 'success', data: [] }),
				makeQueryResult({ isSuccess: true, isPlaceholderData: false, status: 'success', data: [] }),
			];
			popup.rerender();

			const tabWhenEmpty = popup.dispatchKeyDown('Tab', 9);
			expect(tabWhenEmpty.defaultPrevented).toBe(false);
			expect(popup.replaceText).not.toHaveBeenCalled();

			// Resolved results arrive
			queryState = [
				makeQueryResult({ isSuccess: true, isPlaceholderData: false, status: 'success', data: heartItems }),
				makeQueryResult({ isSuccess: true, isPlaceholderData: false, status: 'success', data: [] }),
			];
			popup.rerender();

			const tabWhenResolved = popup.dispatchKeyDown('Tab', 9);
			expect(tabWhenResolved.defaultPrevented).toBe(true);
			expect(popup.replaceText).toHaveBeenCalledWith('❤️ ', { start: 0, end: 6 });
		} finally {
			popup.unmount();
		}
	});
});

describe('useComposerBoxPopup integration with useComposerBoxPopupQueries', () => {
	it('does not insert a previous-filter suggestion while a new query loads and allows Tab on cached background refetches', async () => {
		const smileInitial = createDeferred<TestItem[]>();
		const heartQuery = createDeferred<TestItem[]>();
		const smileRefetch = createDeferred<TestItem[]>();
		let smileCalls = 0;

		let text = '';
		const popup = renderPopup(
			[
				createEmojiOption((filter) => {
					if (filter === 'smile') {
						smileCalls += 1;
						return smileCalls === 1 ? smileInitial.promise : smileRefetch.promise;
					}
					return heartQuery.promise;
				}),
			],
			() => text,
		);

		try {
			text = ':smile';
			popup.triggerInput();
			await act(async () => {
				smileInitial.resolve([
					{ _id: ':smile:', value: '😄' },
					{ _id: ':smiley:', value: '😃' },
				]);
			});

			await waitFor(() => {
				expect(popup.result.current.items?.[0]?.isSuccess).toBe(true);
				expect(popup.result.current.items?.[0]?.data?.map((item) => item._id)).toEqual([':smile:', ':smiley:']);
			});

			// With @tanstack/react-query 5.65.1, useQueries instantiates a fresh QueryObserver per queryHash, so filter changes clear data to undefined while pending.
			text = ':heart';
			popup.triggerInput();
			await waitFor(() => {
				expect(popup.result.current.filter).toBe('heart');
				expect(popup.result.current.items?.[0]?.isPending).toBe(true);
				expect(popup.result.current.items?.[0]?.isPlaceholderData).toBe(false);
			});

			const tabWhileLoading = popup.dispatchKeyDown('Tab', 9);
			expect(tabWhileLoading.defaultPrevented).toBe(false);
			expect(popup.replaceText).not.toHaveBeenCalled();

			await act(async () => {
				heartQuery.resolve([{ _id: ':heart:', value: '❤️' }]);
			});

			await waitFor(() => {
				expect(popup.result.current.items?.[0]?.isSuccess).toBe(true);
				expect(popup.result.current.items?.[0]?.data?.map((item) => item._id)).toEqual([':heart:']);
			});

			const tabAfterHeartResolve = popup.dispatchKeyDown('Tab', 9);
			expect(tabAfterHeartResolve.defaultPrevented).toBe(true);
			expect(popup.replaceText).toHaveBeenCalledWith('❤️ ', { start: 0, end: 6 });
			popup.replaceText.mockClear();

			// Returning to cached :smile triggers a background refetch (isFetching=true, isPlaceholderData=false); Tab still works.
			text = ':smile';
			popup.triggerInput();
			await waitFor(() => {
				expect(popup.result.current.filter).toBe('smile');
				expect(popup.result.current.items?.[0]?.isFetching).toBe(true);
				expect(popup.result.current.items?.[0]?.isPlaceholderData).toBe(false);
				expect(popup.result.current.items?.[0]?.data?.map((item) => item._id)).toEqual([':smile:', ':smiley:']);
			});

			const tabDuringRefetch = popup.dispatchKeyDown('Tab', 9);
			expect(tabDuringRefetch.defaultPrevented).toBe(true);
			expect(popup.replaceText).toHaveBeenCalledWith('😄 ', { start: 0, end: 6 });
		} finally {
			popup.unmount();
		}
	});
});
