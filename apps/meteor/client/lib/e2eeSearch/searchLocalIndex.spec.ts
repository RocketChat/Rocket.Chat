import type { E2EESearchHit, E2EESearchQuery, ISearchIndexBackend } from '@rocket.chat/desktop-api';

import { createFakeSearchIndexBackend } from '../../../tests/mocks/client/fakeSearchIndexBackend';
import { searchLocalIndex } from './searchLocalIndex';

const createBackend = (hits: E2EESearchHit[] = []) =>
	({
		search: jest.fn(async () => hits),
	}) as unknown as jest.Mocked<ISearchIndexBackend>;

const hit = (id: string, rid: string): E2EESearchHit => ({ id, rid, ts: 1, snippet: `<mark>${id}</mark>`, uid: 'u1', username: 'alice' });

describe('searchLocalIndex', () => {
	it('searches the room newest first with the trimmed text and the limit', async () => {
		const backend = createBackend([hit('m1', 'r1')]);

		await expect(searchLocalIndex(backend, { searchText: '  needle ', rid: 'r1', limit: 10 })).resolves.toEqual([hit('m1', 'r1')]);
		expect(backend.search).toHaveBeenCalledWith({ text: 'needle', rid: 'r1', order: 'recent', limit: 10 });
	});

	it('does not search for an empty text', async () => {
		const backend = createBackend([hit('m1', 'r1')]);

		await expect(searchLocalIndex(backend, { searchText: '   ', rid: 'r1', limit: 10 })).resolves.toEqual([]);
		expect(backend.search).not.toHaveBeenCalled();
	});

	it('lists no hit for a filter that only the server can apply', async () => {
		const backend = createBackend([hit('m1', 'r1')]);

		await expect(searchLocalIndex(backend, { searchText: 'is:pinned needle', rid: 'r1', limit: 10 })).resolves.toEqual([]);
		expect(backend.search).not.toHaveBeenCalled();
	});

	it('drops the hits of other rooms', async () => {
		const backend = createBackend([hit('m1', 'r1'), hit('m2', 'r2')]);

		await expect(searchLocalIndex(backend, { searchText: 'm', rid: 'r1', limit: 10 })).resolves.toEqual([hit('m1', 'r1')]);
	});

	it('cuts a text of more than 16 words or 1024 characters to what the desktop index accepts, and still finds the message', async () => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: 'u1' });
		const body = Array.from({ length: 20 }, (_, i) => `word${i}`).join(' ');
		await backend.upsert([{ id: 'm1', rid: 'r1', uid: 'u1', username: 'alice', ts: 1, updatedAt: 1, kind: 'text', body }]);
		jest.spyOn(backend, 'searchRecentPage');

		await expect(searchLocalIndex(backend, { searchText: body, rid: 'r1', limit: 10 })).resolves.toMatchObject([{ id: 'm1' }]);
		await expect(searchLocalIndex(backend, { searchText: `word1 ${'x'.repeat(2000)}`, rid: 'r1', limit: 10 })).resolves.toEqual([]);

		const texts = (backend.searchRecentPage as jest.Mock).mock.calls.map(([query]) => query.text as string);
		expect(texts[0].split(' ')).toHaveLength(16);
		expect(texts[1]).toHaveLength(1024);
	});

	it('keeps a Hindi word with vowel signs whole, so a text of 8 such words is not cut into single letters', async () => {
		const backend = createBackend();
		const searchText = 'नमस्ते दुनिया किताब पढ़ना सीखना हिंदी भाषा सुंदर';

		await searchLocalIndex(backend, { searchText, rid: 'r1', limit: 10 });

		expect(backend.search).toHaveBeenCalledWith(expect.objectContaining({ text: searchText }));
	});

	it('splits words at an emoji variation selector and drops a word with no letter, as the desktop index does', async () => {
		const backend = createBackend();
		const words = Array.from({ length: 16 }, (_, i) => `word${i}`);

		await searchLocalIndex(backend, { searchText: `❤️heart ❤️ ${words.join(' ')}`, rid: 'r1', limit: 10 });

		expect(backend.search).toHaveBeenCalledWith(expect.objectContaining({ text: ['heart', ...words.slice(0, 15)].join(' ') }));
	});

	it('keeps the limit between 1 and 100', async () => {
		const backend = createBackend();

		await searchLocalIndex(backend, { searchText: 'a', rid: 'r1', limit: 500 });
		await searchLocalIndex(backend, { searchText: 'a', rid: 'r1', limit: 0 });

		expect(backend.search.mock.calls.map(([query]) => query.limit)).toEqual([100, 1]);
	});
});

describe('searchLocalIndex filters', () => {
	const authorHit = (id: string, uid: string, username: string): E2EESearchHit => ({ id, rid: 'r1', ts: 1, snippet: id, uid, username });

	it('sends the words without the filters, and the date range of after: and before:', async () => {
		const backend = createBackend();

		await searchLocalIndex(backend, { searchText: 'invoice after:01-02-2025 before:10/03/2025', rid: 'r1', limit: 10 });

		expect(backend.search).toHaveBeenCalledWith({
			text: 'invoice',
			rid: 'r1',
			order: 'recent',
			limit: 10,
			from: Date.UTC(2025, 1, 2),
			to: Date.UTC(2025, 2, 10),
		});
	});

	it('starts the day at midnight in the time zone of the user, like the server message search', async () => {
		const backend = createBackend();

		await searchLocalIndex(backend, { searchText: 'invoice on:5.6.2024', rid: 'r1', limit: 10, utcOffset: -3 });

		expect(backend.search.mock.calls[0][0]).toMatchObject({
			from: Date.UTC(2024, 5, 5) + 3 * 60 * 60 * 1000,
			to: Date.UTC(2024, 5, 6) + 3 * 60 * 60 * 1000 - 1,
		});
	});

	it('limits on: to that one day', async () => {
		const backend = createBackend();

		await searchLocalIndex(backend, { searchText: 'on:5.6.2024 invoice', rid: 'r1', limit: 10 });

		expect(backend.search.mock.calls[0][0]).toMatchObject({
			text: 'invoice',
			from: Date.UTC(2024, 5, 5),
			to: Date.UTC(2024, 5, 6) - 1,
		});
	});

	it('gives from:me to the index as the user id of the logged-in user', async () => {
		const backend = createBackend();

		await searchLocalIndex(backend, { searchText: 'invoice from:me', rid: 'r1', limit: 10, self: { uid: 'u-self' } });

		expect(backend.search.mock.calls[0][0]).toMatchObject({ text: 'invoice', uid: 'u-self', limit: 10 });
	});

	it('gives a known username to the index as its user id, case-insensitive', async () => {
		const backend = createBackend();
		const resolveUid = jest.fn((username: string) => (username === 'alice' ? 'u-alice' : undefined));

		await searchLocalIndex(backend, { searchText: 'invoice from:Alice', rid: 'r1', limit: 10, resolveUid });

		expect(resolveUid).toHaveBeenCalledWith('alice');
		expect(backend.search.mock.calls[0][0]).toMatchObject({ text: 'invoice', uid: 'u-alice' });
	});

	it('gives one unknown username to the index as a username filter, so no page is filtered on the client', async () => {
		const backend = createBackend([authorHit('m1', 'u-bob', 'Bob')]);

		await expect(searchLocalIndex(backend, { searchText: 'invoice from:Bob', rid: 'r1', limit: 10 })).resolves.toEqual([
			authorHit('m1', 'u-bob', 'Bob'),
		]);
		expect(backend.search.mock.calls[0][0]).toMatchObject({ text: 'invoice', username: 'bob', limit: 10 });
		expect(backend.search.mock.calls[0][0]).not.toHaveProperty('uid');
	});

	it('finds an old message of unknown usernames behind more than 100 newer hits of other authors', async () => {
		const docs: E2EESearchHit[] = [
			...Array.from({ length: 250 }, (_, i) => ({ ...authorHit(`new${i}`, 'u-carol', 'carol'), ts: 1000 - Math.floor(i / 3) })),
			{ ...authorHit('old', 'u-bob', 'bob'), ts: 10 },
		];
		const backend = {
			search: jest.fn(async ({ to = Number.MAX_SAFE_INTEGER, limit = 50 }: E2EESearchQuery) =>
				docs.filter((doc) => doc.ts <= to).slice(0, limit),
			),
		} as unknown as jest.Mocked<ISearchIndexBackend>;

		await expect(searchLocalIndex(backend, { searchText: 'invoice from:bob from:dan', rid: 'r1', limit: 10 })).resolves.toEqual([
			{ ...authorHit('old', 'u-bob', 'bob'), ts: 10 },
		]);
		expect(backend.search.mock.calls.every(([query]) => query.limit === 100 && !('uid' in query))).toBe(true);
	});

	it('reads at most 20 index pages when it filters the hits, so a rare author does not read the whole index', async () => {
		const docs: E2EESearchHit[] = Array.from({ length: 5000 }, (_, i) => ({ ...authorHit(`m${i}`, 'u-carol', 'carol'), ts: 5000 - i }));
		const backend = {
			search: jest.fn(async ({ to = Number.MAX_SAFE_INTEGER, limit = 50 }: E2EESearchQuery) =>
				docs.filter((doc) => doc.ts <= to).slice(0, limit),
			),
		} as unknown as jest.Mocked<ISearchIndexBackend>;

		await expect(searchLocalIndex(backend, { searchText: 'from:bob from:dan', rid: 'r1', limit: 10 })).resolves.toEqual([]);
		expect(backend.search).toHaveBeenCalledTimes(20);
	});

	it('moves past a millisecond that holds more hits than one page', async () => {
		const docs: E2EESearchHit[] = [
			...Array.from({ length: 150 }, (_, i) => ({ ...authorHit(`same${i}`, 'u-carol', 'carol'), ts: 1000 })),
			{ ...authorHit('old', 'u-bob', 'bob'), ts: 10 },
		];
		const backend = {
			search: jest.fn(async ({ to = Number.MAX_SAFE_INTEGER, limit = 50 }: E2EESearchQuery) =>
				docs.filter((doc) => doc.ts <= to).slice(0, limit),
			),
		} as unknown as jest.Mocked<ISearchIndexBackend>;

		await expect(searchLocalIndex(backend, { searchText: 'from:bob from:dan', rid: 'r1', limit: 10 })).resolves.toEqual([
			{ ...authorHit('old', 'u-bob', 'bob'), ts: 10 },
		]);
		expect(backend.search).toHaveBeenCalledTimes(3);
	});

	it('stops paging when the index has no older hits, and keeps the date range of the text', async () => {
		const base = Date.UTC(2025, 5, 1);
		const pages = [
			Array.from({ length: 100 }, (_, i) => ({ ...authorHit(`a${i}`, 'u-carol', 'carol'), ts: base + 500 - i })),
			[{ ...authorHit('b', 'u-bob', 'bob'), ts: base + 300 }],
		];
		const backend = { search: jest.fn(async () => pages.shift() ?? []) } as unknown as jest.Mocked<ISearchIndexBackend>;

		await expect(searchLocalIndex(backend, { searchText: 'from:bob from:dan after:01-01-2025', rid: 'r1', limit: 10 })).resolves.toEqual([
			{ ...authorHit('b', 'u-bob', 'bob'), ts: base + 300 },
		]);
		expect(backend.search).toHaveBeenCalledTimes(2);
		expect(backend.search.mock.calls[1][0]).toMatchObject({ to: base + 401, from: Date.UTC(2025, 0, 2) });
	});

	it('keeps the hits of each author when the text has more than one from:', async () => {
		const backend = createBackend([authorHit('m1', 'u-bob', 'bob'), authorHit('m2', 'u-carol', 'carol'), authorHit('m3', 'u-dan', 'dan')]);

		const hits = await searchLocalIndex(backend, {
			searchText: 'invoice from:bob from:me',
			rid: 'r1',
			limit: 2,
			self: { uid: 'u-carol' },
			resolveUid: (username) => (username === 'bob' ? 'u-bob' : undefined),
		});

		expect(hits).toEqual([authorHit('m1', 'u-bob', 'bob'), authorHit('m2', 'u-carol', 'carol')]);
	});

	it('searches the room with an empty text when the text has only filters', async () => {
		const backend = createBackend([authorHit('m2', 'u-self', 'me'), hit('m1', 'r2')]);

		await expect(
			searchLocalIndex(backend, { searchText: ' from:me after:01-01-2025 ', rid: 'r1', limit: 10, self: { uid: 'u-self' } }),
		).resolves.toEqual([authorHit('m2', 'u-self', 'me')]);
		expect(backend.search).toHaveBeenCalledWith({
			text: '',
			rid: 'r1',
			order: 'recent',
			limit: 10,
			uid: 'u-self',
			from: Date.UTC(2025, 0, 2),
		});
	});

	it('searches with an empty text for a date filter alone', async () => {
		const backend = createBackend();

		await searchLocalIndex(backend, { searchText: 'before:01-01-2025', rid: 'r1', limit: 10 });

		expect(backend.search).toHaveBeenCalledWith({ text: '', rid: 'r1', order: 'recent', limit: 10, to: Date.UTC(2025, 0, 1) });
	});
	describe('more than one index page', () => {
		const pagedBackend = (count: number) => {
			const all = Array.from({ length: count }, (_, i): E2EESearchHit => ({
				id: `m${i}`,
				rid: 'r1',
				ts: 10_000 - i,
				snippet: `m${i}`,
				uid: 'u1',
				username: 'alice',
			}));
			return {
				search: jest.fn(async (query: E2EESearchQuery) =>
					all.filter((item) => query.to === undefined || item.ts <= query.to).slice(0, Math.min(100, query.limit ?? 50)),
				),
			} as unknown as jest.Mocked<ISearchIndexBackend>;
		};

		it('reads older pages until it has the limit, past the 100 hits of one index call', async () => {
			const backend = pagedBackend(250);

			const hits = await searchLocalIndex(backend, { searchText: 'needle', rid: 'r1', limit: 230 });

			expect(hits.map(({ id }) => id)).toEqual(Array.from({ length: 230 }, (_, i) => `m${i}`));
			expect(backend.search.mock.calls.map(([query]) => query.limit)).toEqual([100, 100, 100]);
		});

		it('stops at the end of the matches', async () => {
			const backend = pagedBackend(120);

			await expect(searchLocalIndex(backend, { searchText: 'needle', rid: 'r1', limit: 300 })).resolves.toHaveLength(120);
		});

		it('stops reading pages when the search is replaced', async () => {
			const backend = pagedBackend(1000);
			const controller = new AbortController();
			backend.search.mockImplementationOnce(async () => {
				controller.abort();
				return Array.from({ length: 100 }, (_, i): E2EESearchHit => ({
					id: `x${i}`,
					rid: 'r1',
					ts: 5000 - i,
					snippet: '',
					uid: 'u9',
					username: 'zed',
				}));
			});

			await expect(
				searchLocalIndex(backend, { searchText: 'needle from:nobody from:else', rid: 'r1', limit: 10, signal: controller.signal }),
			).rejects.toThrow();
			expect(backend.search).toHaveBeenCalledTimes(1);
		});
	});

	it('reads from:Me as a username, not as the logged-in user, like the server', async () => {
		const backend = createBackend([]);

		await searchLocalIndex(backend, { searchText: 'from:Me', rid: 'r1', limit: 10, self: { uid: 'u-self' }, resolveUid: () => undefined });

		expect(backend.search.mock.calls[0][0]).toMatchObject({ username: 'me' });
		expect(backend.search.mock.calls[0][0]).not.toHaveProperty('uid');
	});
	describe('with the cursor paging of the desktop index', () => {
		const openBackend = async (count: number, author = { uid: 'u1', username: 'alice' }, ts = (_i: number) => 5) => {
			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u1' });
			await backend.upsert(
				Array.from({ length: count }, (_, i) => ({
					id: `m${i}`,
					rid: 'r1',
					...author,
					ts: ts(i),
					updatedAt: 1,
					kind: 'text' as const,
					body: 'hello',
				})),
			);
			return backend;
		};

		it('lists every hit of a millisecond that holds more than one page of hits', async () => {
			const backend = await openBackend(150);

			const hits = await searchLocalIndex(backend, { searchText: 'hello', rid: 'r1', limit: 1000 });

			expect(hits).toHaveLength(150);
			expect(new Set(hits.map(({ id }) => id)).size).toBe(150);
		});

		it('lists a message once when the index repeats a full page of a millisecond, and goes on to the hits after it', async () => {
			const backend = await openBackend(0);
			const hits = Array.from({ length: 150 }, (_, i) => hit(`m${i}`, 'r1'));
			const first = { hits: hits.slice(0, 100), nextCursor: { ts: 5, id: 'm99' } };
			jest
				.spyOn(backend, 'searchRecentPage')
				.mockResolvedValueOnce(first)
				.mockResolvedValueOnce({ hits: [hits[99], ...hits.slice(0, 99)], nextCursor: { ts: 5, id: 'm98' } })
				.mockResolvedValueOnce({ hits: hits.slice(99) });

			await expect(searchLocalIndex(backend, { searchText: 'hello', rid: 'r1', limit: 1000 })).resolves.toEqual(hits);
		});

		it('stops when the index answers with the cursor that it was asked for', async () => {
			const backend = await openBackend(0);
			const page = { hits: [hit('m1', 'r1')], nextCursor: { ts: 5, id: 'm1' } };
			const searchRecentPage = jest.spyOn(backend, 'searchRecentPage').mockResolvedValue(page);

			await expect(searchLocalIndex(backend, { searchText: 'hello', rid: 'r1', limit: 10 })).resolves.toEqual(page.hits);
			expect(searchRecentPage).toHaveBeenCalledTimes(2);
		});

		it('reads at most 20 index pages when it filters the hits', async () => {
			const backend = await openBackend(5000, { uid: 'u-carol', username: 'carol' }, (i) => 5000 - i);
			const searchRecentPage = jest.spyOn(backend, 'searchRecentPage');

			await expect(searchLocalIndex(backend, { searchText: 'from:bob from:dan', rid: 'r1', limit: 10 })).resolves.toEqual([]);
			expect(searchRecentPage).toHaveBeenCalledTimes(20);
		});

		it('uses the time-bound search when the desktop index has no cursor paging', async () => {
			const backend = await openBackend(3);
			const legacy: ISearchIndexBackend = { ...backend, searchRecentPage: undefined };
			const search = jest.spyOn(legacy, 'search');

			await expect(searchLocalIndex(legacy, { searchText: 'hello', rid: 'r1', limit: 10 })).resolves.toHaveLength(3);
			expect(search).toHaveBeenCalled();
		});
	});
});
