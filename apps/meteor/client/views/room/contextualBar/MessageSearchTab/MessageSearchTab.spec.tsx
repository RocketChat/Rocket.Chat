import type { IMessage, IMessageSearchProvider, IUser } from '@rocket.chat/core-typings';
import type { E2EESearchDoc, ISearchIndexBackend } from '@rocket.chat/desktop-api';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { E2EESearchContextValue, E2EESearchIndex, E2EESearchSettings } from '@rocket.chat/ui-contexts';
import { E2EESearchContext } from '@rocket.chat/ui-contexts';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { VirtuosoMockContext } from 'react-virtuoso';

import { createFakeSearchIndexBackend } from '../../../../../tests/mocks/client/fakeSearchIndexBackend';
import { toRoomCoverage } from '../../../../lib/e2eeSearch/roomCoverage';
import type { SearchIndexProgress } from '../../../../lib/e2eeSearch/searchIndexScheduler';
import { searchLocalIndex } from '../../../../lib/e2eeSearch/searchLocalIndex';
import { toSearchDoc } from '../../../../lib/e2eeSearch/toSearchDoc';
import { useRoomMessageSearch } from './hooks/useRoomMessageSearch';
import MessageSearchTab from './MessageSearchTab';

let mockBackend: ISearchIndexBackend | undefined;
let mockProgress: SearchIndexProgress | undefined;
let mockIndexExpected = false;
let mockIndexStatus: 'closed' | 'opening' | 'failed' | 'unavailable' | undefined;
let mockChosenRooms: string[] = ['r1'];
const mockStartIndexing = jest.fn(async (_rid: string) => true);
let mockDesktopIndexRoom: (() => void) | undefined = jest.fn();
const mockOpenSettings = jest.fn();
const mockRoomCatchUp = jest.fn();
const mockIndexVersion = {
	value: 0,
	listeners: new Set<() => void>(),
	bump() {
		this.value++;
		this.listeners.forEach((listener) => listener());
	},
};

const indexes = new WeakMap<ISearchIndexBackend, E2EESearchIndex>();
let lastIndexId = 0;

const toIndex = (backend: ISearchIndexBackend): E2EESearchIndex => {
	let index = indexes.get(backend);
	if (!index) {
		index = {
			id: ++lastIndexId,
			search: (params) => searchLocalIndex(backend, params),
			getRoomCoverage: async (rid) => toRoomCoverage(await backend.getRoomState(rid)),
		};
		indexes.set(backend, index);
	}
	return index;
};

let settingsSnapshot: E2EESearchSettings | undefined;

// Each store reads the variables of the test, and a bump of the index version tells every store to read them again.
const hostStore = <T,>(get: () => T) => ({
	get,
	subscribe: (listener: () => void) => {
		mockIndexVersion.listeners.add(listener);
		return () => mockIndexVersion.listeners.delete(listener);
	},
});

const host: E2EESearchContextValue = {
	available: true,
	get canIndexRoom() {
		return !!mockDesktopIndexRoom;
	},
	status: hostStore(() => (mockBackend ? 'open' : (mockIndexStatus ?? 'closed'))),
	settings: hostStore(() => {
		if (settingsSnapshot?.enabled !== mockIndexExpected || settingsSnapshot.rooms !== mockChosenRooms) {
			settingsSnapshot = { enabled: mockIndexExpected, rooms: mockChosenRooms };
		}
		return settingsSnapshot;
	}),
	progress: hostStore(() => mockProgress),
	indexVersion: hostStore(() => mockIndexVersion.value),
	index: hostStore(() => (mockBackend ? toIndex(mockBackend) : undefined)),
	queryLoadedMessageAuthor: () => ({ get: () => undefined, subscribe: () => () => undefined }),
	indexRoom: (rid) => mockStartIndexing(rid),
	openSettings: () => mockOpenSettings(),
	requestRoomCatchUp: (rid) => mockRoomCatchUp(rid, true),
};

const withE2EESearch = (children: ReactNode) => <E2EESearchContext.Provider value={host}>{children}</E2EESearchContext.Provider>;

// Virtuoso does not report the list height in jsdom when the rows change, so the list reports it as a browser does once it
// measured the rows: only when the height changed.
jest.mock('react-virtuoso', () => {
	const actual = jest.requireActual<typeof import('react-virtuoso')>('react-virtuoso');
	const { createElement, useEffect, useRef } = jest.requireActual<typeof import('react')>('react');
	return {
		...actual,
		Virtuoso: (props: Parameters<typeof actual.Virtuoso>[0]) => {
			const { totalListHeightChanged, data } = props;
			const reportedHeight = useRef(0);
			useEffect(() => {
				const height = (data?.length ?? 0) * 64;
				if (!height || height === reportedHeight.current) return;
				reportedHeight.current = height;
				totalListHeightChanged?.(height);
			}, [totalListHeightChanged, data]);
			return createElement(actual.Virtuoso, props);
		},
	};
});

// Virtuoso cannot measure in jsdom, so it renders the rows that fit the size the context gives: more than the longest list here.
const withVirtuoso = (children: ReactNode) => (
	<VirtuosoMockContext.Provider value={{ viewportHeight: 4000, itemHeight: 64 }}>{children}</VirtuosoMockContext.Provider>
);

const appRoot = () => mockAppRoot().wrap(withE2EESearch).wrap(withVirtuoso);

const provider: IMessageSearchProvider = {
	key: 'defaultProvider',
	i18nLabel: 'Default_provider',
	description: '',
	supportsSuggestions: false,
	settings: { GlobalSearchEnabled: false },
} as unknown as IMessageSearchProvider;

jest.mock('./hooks/useMessageSearchProviderQuery', () => ({
	useMessageSearchProviderQuery: () => ({ data: provider, isSuccess: true, isError: false }),
}));

let mockRoomEncrypted = true;
let mockSubscription: object | undefined;

jest.mock('../../contexts/RoomContext', () => ({
	useRoom: () => ({ _id: 'r1', t: 'p', name: 'secret', encrypted: mockRoomEncrypted }),
	useRoomSubscription: () => mockSubscription,
}));

jest.mock('../../../../stores', () => ({
	Users: { state: { find: () => undefined } },
	Messages: {
		state: { find: () => undefined },
		useStore: (selector: (state: { get: (id: string) => unknown }) => unknown) => selector({ get: () => undefined }),
	},
}));

jest.mock('../../../../lib/getRoomTypeTranslation', () => ({
	getRoomTypeTranslation: () => 'Private group',
}));

// The server search list, which a local search does not render.
jest.mock('../../MessageList/providers/MessageListProvider', () => () => null);
jest.mock('../../MessageList/MessageListErrorBoundary', () => () => null);
jest.mock('../../../../components/message/variants/RoomMessage', () => () => null);
jest.mock('../../../../components/message/variants/SystemMessage', () => () => null);

const self = { _id: 'u-self', username: 'jean', utcOffset: -3 } as IUser;

const message = (id: string, uid: string, date: Date, body: string): E2EESearchDoc => ({
	id,
	rid: 'r1',
	uid,
	username: uid === self._id ? 'jean' : 'bob',
	ts: date.getTime(),
	updatedAt: 1,
	kind: 'text',
	body,
});

const renderTab = (dispatchToast: (...args: unknown[]) => void = () => undefined) =>
	render(<MessageSearchTab />, {
		wrapper: appRoot()
			.withToastMessageDispatch(dispatchToast)
			.withUser(self)
			.withEndpoint('GET', '/v1/chat.search', () => ({ messages: [] }))
			.withTranslations('en', 'core', {
				Encrypted_content_cannot_be_searched: 'Encrypted content cannot be searched.',
				E2E_Local_Search_Room_Indexed_Limited_Since:
					"Messages since {{date}} are indexed in this room. Older messages are past the history limit in the desktop app's settings.",
				E2E_Local_Search_Room_Indexed_Since: 'Results include every message since {{date}}. Older messages are still being indexed.',
				E2E_Local_Search_Room_Not_Indexed_Yet: 'Older messages of this room are not indexed yet.',
				E2E_Local_Search_Unavailable:
					'Encrypted message search is off on this device, because the system keyring cannot protect the search index. Go to App settings > Encrypted message search to turn it on.',
			})
			.build(),
	});

const progress = (status: SearchIndexProgress['status'], roomsDone: number, rooms = 40): SearchIndexProgress => ({
	status,
	rooms,
	roomsDone,
	roomsSkipped: 0,
	indexed: 300,
	pendingDecrypt: 0,
});

describe('MessageSearchTab local search', () => {
	beforeEach(async () => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: self._id });
		await backend.upsert([
			message('old', 'u-self', new Date(2024, 11, 30), 'old note'),
			message('other', 'u-bob', new Date(2025, 3, 1), 'from bob'),
			message('mine1', 'u-self', new Date(2025, 4, 1), 'first <note>'),
			message('mine2', 'u-self', new Date(2025, 5, 1), 'second note'),
		]);
		jest.spyOn(backend, 'search');
		mockBackend = backend;
	});

	afterEach(() => {
		mockBackend = undefined;
		mockProgress = undefined;
		mockChosenRooms = ['r1'];
		mockIndexExpected = false;
		jest.restoreAllMocks();
	});

	it('sends a text with only filters to the local index and shows the hits, newest first', async () => {
		renderTab();

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'from:me after:01-01-2025');

		const hits = await screen.findAllByRole('button', { name: /note/ });
		expect(hits.map((hit) => hit.textContent)).toEqual([expect.stringContaining('second note'), expect.stringContaining('first <note>')]);
		expect(screen.queryByText('old note')).not.toBeInTheDocument();
		expect(screen.queryByText('from bob')).not.toBeInTheDocument();
		expect(mockBackend?.search).toHaveBeenLastCalledWith({
			text: '',
			rid: 'r1',
			order: 'recent',
			limit: 10,
			uid: 'u-self',
			from: Date.UTC(2025, 0, 2) + 3 * 60 * 60 * 1000,
		});
	});

	it('also searches the server, and lists its messages that are not encrypted with the local hits, newest first', async () => {
		const serverSearch = jest.fn(() => ({
			messages: [
				{ _id: 'plain', rid: 'r1', ts: new Date(2025, 4, 15), msg: 'plain note', u: { _id: 'u-bob', username: 'bob' } },
				{ _id: 'mine2', rid: 'r1', ts: new Date(2025, 5, 1), msg: 'ciphertext', t: 'e2e', u: { _id: 'u-self', username: 'jean' } },
				{ _id: 'joined', rid: 'r1', ts: new Date(2025, 4, 20), msg: 'note', t: 'uj', u: { _id: 'u-bob', username: 'bob' } },
			] as never[],
		}));
		render(<MessageSearchTab />, {
			wrapper: appRoot().withUser(self).withEndpoint('GET', '/v1/chat.search', serverSearch).build(),
		});

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'note');

		await waitFor(() =>
			expect(screen.getAllByRole('button', { name: /note/ }).map((hit) => hit.textContent)).toEqual([
				expect.stringContaining('second note'),
				expect.stringContaining('plain note'),
				expect.stringContaining('first <note>'),
				expect.stringContaining('old note'),
			]),
		);
		expect(serverSearch).toHaveBeenCalled();
		// The key of an encrypted message in the room marks the hits of the local index only.
		const encryptedMark = (name: RegExp) => within(screen.getByRole('button', { name })).queryByRole('img', { name: 'Encrypted_message' });
		expect(encryptedMark(/second note/)).not.toBeNull();
		expect(encryptedMark(/plain note/)).toBeNull();
		expect(screen.queryByText('ciphertext')).not.toBeInTheDocument();
		expect(screen.queryByText('Encrypted_content_cannot_be_searched')).not.toBeInTheDocument();
	});

	it('does not show the server messages of the previous text while the server searches the new one', async () => {
		// The endpoint mock ignores the query, so the test sets the answer before each search.
		let serverAnswer: unknown = {
			messages: [{ _id: 'plain', rid: 'r1', ts: new Date(2025, 4, 15), msg: 'plain invoice', u: { _id: 'u-bob', username: 'bob' } }],
		};
		render(<MessageSearchTab />, {
			wrapper: appRoot()
				.withUser(self)
				.withEndpoint('GET', '/v1/chat.search', () => serverAnswer as never)
				.build(),
		});
		const input = screen.getByRole('textbox', { name: 'Search_Messages' });

		await userEvent.type(input, 'invoice');
		expect(await screen.findByRole('button', { name: /plain invoice/ })).toBeInTheDocument();

		serverAnswer = new Promise(() => undefined);
		await userEvent.clear(input);
		await userEvent.type(input, 'note');

		expect(await screen.findByRole('button', { name: /second note/ })).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /plain invoice/ })).not.toBeInTheDocument();
	});

	it('offers to load more, not "no results", while the server pages hold only encrypted messages', async () => {
		const encryptedDocs = Array.from({ length: 30 }, (_, i) => ({
			_id: `e${i}`,
			rid: 'r1',
			ts: new Date(2025, 6, 1, 0, i),
			msg: 'ciphertext',
			t: 'e2e',
			u: { _id: 'u-bob', username: 'bob' },
		}));
		render(<MessageSearchTab />, {
			wrapper: appRoot()
				.withUser(self)
				.withEndpoint('GET', '/v1/chat.search', () => ({ messages: encryptedDocs as never[] }))
				.build(),
		});

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'nothing-local');

		expect(await screen.findByRole('button', { name: 'Load_more' })).toBeInTheDocument();
		expect(screen.queryByRole('heading', { name: 'No_results_found' })).not.toBeInTheDocument();
		expect(screen.getByRole('status')).not.toHaveTextContent('No_results_found');
	});

	it('says that the search text also goes to the server', () => {
		renderTab();

		expect(screen.getByText('E2E_Local_Search_Server_Hint')).toBeInTheDocument();
	});

	it('lists only the server messages of the local day window of a date filter', async () => {
		const serverSearch = jest.fn(() => ({
			messages: [
				// 14 May at 22:00 for a user at UTC-3.
				{ _id: 'eve', rid: 'r1', ts: new Date(Date.UTC(2025, 4, 15, 1)), msg: 'eve note', u: { _id: 'u-bob', username: 'bob' } },
				{ _id: 'noon', rid: 'r1', ts: new Date(Date.UTC(2025, 4, 15, 12)), msg: 'noon note', u: { _id: 'u-bob', username: 'bob' } },
			] as never[],
		}));
		render(<MessageSearchTab />, {
			wrapper: appRoot().withUser(self).withEndpoint('GET', '/v1/chat.search', serverSearch).build(),
		});

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'note on:15-05-2025');

		expect(await screen.findByRole('button', { name: /noon note/ })).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /eve note/ })).not.toBeInTheDocument();
	});

	it('loads more hits as the list reaches its end, also past the first page', async () => {
		await mockBackend?.upsert(
			Array.from({ length: 25 }, (_, i) => message(`page${i}`, 'u-bob', new Date(2026, 0, 1, 12, i), `paged ${i}`)),
		);
		renderTab();

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'paged');

		await waitFor(() => expect(screen.getAllByRole('button', { name: /paged/ })).toHaveLength(25), { timeout: 5000 });
	});

	it('runs the search again when the index changes, so a hit that the indexing adds later shows', async () => {
		renderTab();
		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'later');
		expect(await screen.findByRole('heading', { name: 'No_results_found' })).toBeInTheDocument();

		await mockBackend?.upsert([message('late', 'u-bob', new Date(2026, 0, 2), 'indexed later')]);
		act(() => mockIndexVersion.bump());

		expect(await screen.findByRole('button', { name: /indexed later/ })).toBeInTheDocument();
	});

	it('removes the hits at once when the user removes the room from the index in the settings', async () => {
		mockIndexExpected = true;
		renderTab();
		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'note');
		expect(await screen.findByRole('button', { name: /second note/ })).toBeInTheDocument();

		// The index still holds the hits of the room: its removal from the index has not run yet. A bump of the index version
		// makes every store of the host read the settings again.
		mockChosenRooms = [];
		act(() => mockIndexVersion.bump());

		expect(await screen.findByText('E2E_Local_Search_Room_Not_Chosen_Title')).toBeInTheDocument();
		await waitFor(() => expect(screen.queryByRole('button', { name: /note/ })).not.toBeInTheDocument());
	});

	it('ends the loading state when the local index refuses the search', async () => {
		const search = jest.mocked(mockBackend?.search);
		search?.mockRejectedValue(new Error('query.text has more than 16 words'));
		renderTab();

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'note');
		await waitFor(() => expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'note' })));
		// The rejected search settles: the hits of the earlier texts no longer stand in for it.
		await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

		expect(screen.getByRole('heading', { name: 'No_results_found' })).toBeInTheDocument();
	});

	it('asks for a catch-up of the room while its local search is open', async () => {
		mockRoomCatchUp.mockClear();
		renderTab();

		expect(await screen.findByRole('textbox', { name: 'Search_Messages' })).toBeInTheDocument();
		expect(mockRoomCatchUp).toHaveBeenCalledWith('r1', true);
	});

	it('does not search the local index for an empty text', async () => {
		renderTab();

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), '   ');

		await new Promise((resolve) => setTimeout(resolve, 400));
		expect(mockBackend?.search).not.toHaveBeenCalled();
		expect(screen.queryByRole('button', { name: /note/ })).not.toBeInTheDocument();
	});

	const progressLine = () => screen.queryByText(/Results include every message since|not indexed yet/);

	it.each(['indexing', 'backing-off'] as const)(
		'shows how far back the index holds the room while its backfill runs (%s)',
		async (status) => {
			mockProgress = progress(status, 12);
			await mockBackend?.setRoomState('r1', {
				lastUpdate: Date.UTC(2026, 10, 9),
				backfillCursor: `${Date.UTC(2026, 7, 14, 15)}_m1`,
				backfillDone: false,
			});
			renderTab();

			expect(
				await screen.findByText(/^Results include every message since .*2026.*\. Older messages are still being indexed\.$/),
			).toBeInTheDocument();
			expect(screen.getByText(/since August 14th, 2026 /)).toBeInTheDocument();
		},
	);

	it.each(['indexing', 'stopped'] as const)('says that the room is not indexed yet before its first backfill page (%s)', async (status) => {
		mockProgress = progress(status, 12);
		renderTab();

		expect(await screen.findByText('Older messages of this room are not indexed yet.')).toBeInTheDocument();
	});

	it.each([
		['done', progress('done', 40)],
		['every room backfilled, catch-up running', progress('indexing', 40)],
		['no open index', undefined],
	])('shows no indexing progress when %s', async (_case, value) => {
		mockProgress = value;
		renderTab();

		expect(await screen.findByRole('textbox', { name: 'Search_Messages' })).toBeInTheDocument();
		expect(progressLine()).not.toBeInTheDocument();
	});

	it('shows no indexing progress when the backfill of this room is done, while other rooms still index', async () => {
		mockProgress = progress('indexing', 12);
		await mockBackend?.setRoomState('r1', { lastUpdate: Date.UTC(2026, 10, 9), backfillDone: true });
		renderTab();

		expect(await screen.findByRole('textbox', { name: 'Search_Messages' })).toBeInTheDocument();
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(progressLine()).not.toBeInTheDocument();
	});

	it.each([
		['the index is done', progress('done', 40)],
		['other rooms still index', progress('indexing', 12)],
	])('says that the room is indexed once its backfill is done, when %s', async (_case, value) => {
		mockProgress = value;
		await mockBackend?.setRoomState('r1', { lastUpdate: Date.UTC(2026, 10, 9), backfillDone: true });
		renderTab();

		expect(await screen.findByText('E2E_Local_Search_Room_Indexed_Title')).toBeInTheDocument();
		expect(screen.getByText('E2E_Local_Search_Room_Indexed_Description')).toBeInTheDocument();
	});

	it('says since when the room is indexed, instead of that it is indexed, when a history limit stopped its backfill', async () => {
		mockProgress = progress('done', 40);
		await mockBackend?.setRoomState('r1', {
			lastUpdate: Date.UTC(2026, 10, 9),
			backfillDone: true,
			limitedSince: Date.UTC(2025, 7, 14, 15),
		});
		renderTab();

		expect(
			await screen.findByText(/^Messages since August 14th, 2025 .* are indexed in this room\. Older messages are past the history limit/),
		).toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Room_Indexed_Title')).not.toBeInTheDocument();
	});

	it.each([
		['its backfill runs', progress('indexing', 12)],
		['no index is open', undefined],
	])('does not say that the room is indexed while %s', async (_case, value) => {
		mockProgress = value;
		await mockBackend?.setRoomState('r1', { lastUpdate: Date.UTC(2026, 10, 9), backfillDone: false });
		renderTab();

		expect(await screen.findByRole('textbox', { name: 'Search_Messages' })).toBeInTheDocument();
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(screen.queryByText('E2E_Local_Search_Room_Indexed_Title')).not.toBeInTheDocument();
	});
});

describe('MessageSearchTab local search of file messages', () => {
	// A decrypted image upload from a mobile or older web client: the caption is the attachment description, with no message text.
	const fileName = 'Screenshot 2026-10-01 at 13.45.02 from the quarterly planning call.png';
	const fileMessage = {
		_id: 'file1',
		rid: 'r1',
		u: { _id: 'u-self', username: 'jean' },
		ts: new Date(2025, 4, 1),
		_updatedAt: new Date(2025, 4, 1),
		t: 'e2e',
		e2e: 'done',
		msg: '',
		file: { _id: 'f1', name: fileName, type: 'image/png', size: 10, format: 'png' },
		files: [{ _id: 'f1', name: fileName, type: 'image/png', size: 10, format: 'png' }],
		attachments: [
			{ type: 'file', title: fileName, description: 'budget numbers for the board', image_url: '/file-upload/f1', fileId: 'f1' },
		],
	} as unknown as IMessage;

	beforeEach(async () => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: self._id });
		const doc = toSearchDoc(fileMessage);
		await backend.upsert(doc ? [doc] : []);
		mockBackend = backend;
	});

	afterEach(() => {
		mockBackend = undefined;
	});

	it('shows the caption of a file message in a filter-only hit, not only the file name', async () => {
		renderTab();

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'from:me');

		const [hit] = await screen.findAllByRole('button', { name: /budget|Screenshot/ });
		expect(hit).toHaveTextContent('budget numbers for the board');
	});

	it('shows the matched caption of a file message', async () => {
		renderTab();

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'board');

		const [hit] = await screen.findAllByRole('button', { name: /board/ });
		expect(within(hit).getByText('board', { selector: 'mark' })).toBeInTheDocument();
		expect(hit).toHaveTextContent('budget numbers for the board');
	});
});

describe('MessageSearchTab while the local index of this device is not open yet', () => {
	afterEach(() => {
		mockIndexExpected = false;
		mockIndexStatus = undefined;
		mockOpenSettings.mockClear();
	});

	it('shows the server hits before the index opens', async () => {
		mockBackend = undefined;
		mockIndexExpected = true;
		const serverSearch = jest.fn(() => ({
			messages: [
				{ _id: 'plain', rid: 'r1', ts: new Date(2025, 4, 15), msg: 'plain note', u: { _id: 'u-bob', username: 'bob' } },
			] as never[],
		}));
		render(<MessageSearchTab />, {
			wrapper: appRoot().withUser(self).withEndpoint('GET', '/v1/chat.search', serverSearch).build(),
		});

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'note');

		expect(await screen.findByRole('button', { name: /plain note/ })).toBeInTheDocument();
	});

	it('shows the loading state for a text while the index opens, and none for a text of only spaces', async () => {
		mockBackend = undefined;
		mockIndexExpected = true;
		mockIndexStatus = 'opening';
		renderTab();
		const input = screen.getByRole('textbox', { name: 'Search_Messages' });

		await userEvent.type(input, '   ');
		await new Promise((resolve) => setTimeout(resolve, 400));
		expect(screen.queryByRole('progressbar', { name: 'Loading' })).not.toBeInTheDocument();

		await userEvent.type(input, 'secret');
		expect(await screen.findByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
	});

	it.each(['failed', 'closed'] as const)(
		'says why encrypted messages are not searched when the index is %s, and stops loading',
		async (status) => {
			mockBackend = undefined;
			mockIndexExpected = true;
			mockIndexStatus = status;
			renderTab();

			await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'secret');

			expect(screen.getByText(status === 'failed' ? 'E2E_Local_Search_Index_Failed' : 'E2E_Local_Search_Index_Closed')).toBeInTheDocument();
			expect(await screen.findByRole('heading', { name: 'No_results_found' })).toBeInTheDocument();
			expect(screen.queryByRole('progressbar', { name: 'Loading' })).not.toBeInTheDocument();
			// The server search still runs, so a screen reader hears its result.
			expect(screen.getByRole('status')).toHaveTextContent('No_results_found');
		},
	);

	it('says that local search is off on this computer when the index is unavailable, and opens the desktop settings', async () => {
		mockBackend = undefined;
		mockIndexExpected = true;
		mockIndexStatus = 'unavailable';
		renderTab();

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'secret');

		expect(screen.getByText(/^Encrypted message search is off on this device/)).toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Index_Closed')).not.toBeInTheDocument();
		expect(await screen.findByRole('heading', { name: 'No_results_found' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'E2E_Local_Search_Open_Settings' }));
		expect(mockOpenSettings).toHaveBeenCalledTimes(1);
	});

	it('does not say that encrypted messages are searched on this device while the index is unavailable', async () => {
		mockBackend = undefined;
		mockIndexExpected = true;
		mockIndexStatus = 'unavailable';
		renderTab();

		expect(await screen.findByText(/^Encrypted message search is off on this device/)).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'E2E_Local_Search_Open_Settings' })).toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Server_Hint')).not.toBeInTheDocument();
	});

	it.each(['failed', 'closed'] as const)('offers no settings action in the warning when the index is %s', async (status) => {
		mockBackend = undefined;
		mockIndexExpected = true;
		mockIndexStatus = status;
		renderTab();

		expect(await screen.findByRole('textbox', { name: 'Search_Messages' })).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'E2E_Local_Search_Open_Settings' })).not.toBeInTheDocument();
	});
});

describe('MessageSearchTab without a local search backend', () => {
	it('shows the callout of today and no state of the local index', async () => {
		mockBackend = undefined;
		mockProgress = progress('indexing', 12);
		renderTab();

		expect(await screen.findByText('Encrypted content cannot be searched.')).toBeInTheDocument();
		expect(screen.queryByText(/Results include every message since|not indexed yet/)).not.toBeInTheDocument();
		mockProgress = undefined;
	});
});

describe('MessageSearchTab in an encrypted room that this device does not index', () => {
	beforeEach(() => {
		mockBackend = createFakeSearchIndexBackend();
		mockProgress = undefined;
		mockIndexExpected = true;
		mockChosenRooms = [];
		mockStartIndexing.mockClear();
	});

	afterEach(() => {
		mockChosenRooms = ['r1'];
		mockDesktopIndexRoom = jest.fn();
		mockIndexStatus = undefined;
		mockOpenSettings.mockClear();
	});

	it('shows no warning that the index is closed while the index is open', async () => {
		renderTab();

		expect(await screen.findByText('E2E_Local_Search_Room_Not_Chosen_Title')).toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Index_Closed')).not.toBeInTheDocument();
	});

	it('asks the user to index the room, and starts it on a click', async () => {
		renderTab();

		const prompt = await screen.findByText('E2E_Local_Search_Room_Not_Chosen_Title');
		expect(prompt).toBeInTheDocument();
		expect(screen.queryByText('Older messages of this room are not indexed yet.')).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'E2E_Local_Search_Index_Room' }));

		expect(mockStartIndexing).toHaveBeenCalledWith('r1');
	});

	it('shows an error when the desktop app did not add the room', async () => {
		mockStartIndexing.mockResolvedValueOnce(false);
		const dispatchToast = jest.fn();
		renderTab(dispatchToast);

		await userEvent.click(await screen.findByRole('button', { name: 'E2E_Local_Search_Index_Room' }));

		await waitFor(() => expect(dispatchToast).toHaveBeenCalledWith({ type: 'error', message: 'E2E_Local_Search_Index_Room_Failed' }));
	});

	it('offers only the settings with a desktop app that cannot add a room from the search', async () => {
		mockDesktopIndexRoom = undefined;
		renderTab();

		expect(await screen.findByRole('button', { name: 'E2E_Local_Search_Open_Settings' })).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'E2E_Local_Search_Index_Room' })).not.toBeInTheDocument();
	});

	it('opens the local search settings of the desktop app', async () => {
		renderTab();

		await userEvent.click(await screen.findByRole('button', { name: 'E2E_Local_Search_Open_Settings' }));

		expect(mockOpenSettings).toHaveBeenCalledTimes(1);
	});

	it('does not ask to index the room while the index is unavailable, and keeps the warning with its settings action', async () => {
		mockBackend = undefined;
		mockIndexStatus = 'unavailable';
		renderTab();

		expect(await screen.findByText(/^Encrypted message search is off on this device/)).toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Room_Not_Chosen_Title')).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'E2E_Local_Search_Index_Room' })).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'E2E_Local_Search_Open_Settings' }));
		expect(mockOpenSettings).toHaveBeenCalledTimes(1);
	});

	it('does not ask for a room that the device indexes', async () => {
		mockChosenRooms = ['r1'];
		renderTab();

		expect(await screen.findByRole('textbox', { name: 'Search_Messages' })).toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Room_Not_Chosen_Title')).not.toBeInTheDocument();
	});
});

describe('MessageSearchTab in a room whose encryption was turned off', () => {
	beforeEach(async () => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: self._id });
		await backend.upsert([message('old', 'u-bob', new Date(2025, 3, 1), 'old secret note')]);
		mockBackend = backend;
		mockProgress = undefined;
		mockIndexExpected = true;
		mockRoomEncrypted = false;
		mockSubscription = { rid: 'r1' };
	});

	afterEach(() => {
		mockBackend = undefined;
		mockRoomEncrypted = true;
		mockSubscription = undefined;
		mockChosenRooms = ['r1'];
	});

	it('searches the local index for the old encrypted messages and the server for the others, in a chosen room', async () => {
		const serverSearch = jest.fn(() => ({
			messages: [
				{ _id: 'plain', rid: 'r1', ts: new Date(2025, 4, 15), msg: 'plain note', u: { _id: 'u-bob', username: 'bob' } },
			] as never[],
		}));
		render(<MessageSearchTab />, {
			wrapper: appRoot().withUser(self).withEndpoint('GET', '/v1/chat.search', serverSearch).build(),
		});

		await userEvent.type(screen.getByRole('textbox', { name: 'Search_Messages' }), 'note');

		await waitFor(() =>
			expect(screen.getAllByRole('button', { name: /note/ }).map((hit) => hit.textContent)).toEqual([
				expect.stringContaining('plain note'),
				expect.stringContaining('old secret note'),
			]),
		);
	});

	it('searches only the server, and does not ask to index, in a room that the user did not choose', async () => {
		mockChosenRooms = [];
		renderTab();

		expect(await screen.findByRole('textbox', { name: 'Search_Messages' })).toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Server_Hint')).not.toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Room_Not_Chosen_Title')).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'E2E_Local_Search_Index_Room' })).not.toBeInTheDocument();
	});

	it('searches only the server after the user left the chosen room', async () => {
		mockSubscription = undefined;
		renderTab();

		expect(await screen.findByRole('textbox', { name: 'Search_Messages' })).toBeInTheDocument();
		expect(screen.queryByText('E2E_Local_Search_Server_Hint')).not.toBeInTheDocument();
	});
});

describe('MessageSearchTab server search', () => {
	beforeEach(() => {
		mockRoomEncrypted = false;
	});

	afterEach(() => {
		mockRoomEncrypted = true;
		delete provider.settings.PageSize;
	});

	it('requests pages of the size the provider sets', async () => {
		provider.settings.PageSize = 5;
		const serverSearch = jest.fn((_params: { count?: number }) => ({ messages: [] }));
		renderHook(() => useRoomMessageSearch({ searchText: 'note', globalSearch: false }), {
			wrapper: appRoot().withUser(self).withEndpoint('GET', '/v1/chat.search', serverSearch).build(),
		});

		await waitFor(() => expect(serverSearch).toHaveBeenCalledWith(expect.objectContaining({ count: 5 })));
	});

	it('keeps the loaded messages when the next page fails, and loads that page on the next try', async () => {
		const page = (start: number, length: number) => ({
			messages: Array.from({ length }, (_, i) => ({
				_id: `m${start + i}`,
				rid: 'r1',
				ts: new Date(2025, 4, 1),
				msg: 'note',
				u: { _id: 'u-bob', username: 'bob' },
			})) as never[],
		});
		const serverSearch = jest
			.fn(() => page(10, 3))
			.mockImplementationOnce(() => page(0, 10))
			.mockImplementationOnce(() => {
				throw new Error('offline');
			});
		const { result } = renderHook(() => useRoomMessageSearch({ searchText: 'note', globalSearch: false }), {
			wrapper: appRoot().withUser(self).withEndpoint('GET', '/v1/chat.search', serverSearch).build(),
		});
		await waitFor(() => expect(result.current.serverMessages).toHaveLength(10));

		act(() => result.current.loadMore());
		await waitFor(() => expect(serverSearch).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(result.current.loadingMore).toBe(false));

		expect(result.current.serverMessages).toHaveLength(10);
		expect(result.current).toMatchObject({ isServerSearchSuccess: true, resultsShown: true });

		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.serverMessages).toHaveLength(13));
	});
});
