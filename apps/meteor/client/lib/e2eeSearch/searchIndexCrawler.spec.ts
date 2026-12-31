import type { IMessage } from '@rocket.chat/core-typings';

import { createFakeSearchIndexBackend } from '../../../tests/mocks/client/fakeSearchIndexBackend';
import { createSyncMessagesServerMock } from '../../../tests/mocks/client/syncMessagesServerMock';
import type { SyncMessagesServerMock } from '../../../tests/mocks/client/syncMessagesServerMock';
import { createSearchIndexCrawler } from './searchIndexCrawler';
import type { SyncMessagesPage, SyncMessagesParams } from './searchIndexCrawler';

const NOW = Date.parse('2026-10-26T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

const encrypted = (id: string, updatedAt: number, overrides: Partial<IMessage> = {}): IMessage =>
	({
		_id: id,
		rid: 'room1',
		t: 'e2e',
		e2e: 'pending',
		msg: `ciphertext ${id}`,
		u: { _id: 'u1', username: 'alice' },
		ts: new Date(updatedAt),
		_updatedAt: new Date(updatedAt),
		...overrides,
	}) as IMessage;

type SetupOptions = {
	pages?: SyncMessagesPage[];
	maxAgeMs?: number;
	undecryptable?: Set<string>;
	maxPending?: number;
	maxBackfillMessagesPerRoom?: number;
	hasRoomKey?: (rid: string) => Promise<boolean>;
	onError?: (error: unknown) => void;
};

const setup = async ({
	pages = [],
	maxAgeMs,
	undecryptable = new Set<string>(),
	maxPending,
	maxBackfillMessagesPerRoom,
	hasRoomKey,
	onError,
}: SetupOptions = {}) => {
	const backend = createFakeSearchIndexBackend();
	await backend.open({ userId: 'u1' });

	const calls: SyncMessagesParams[] = [];
	const syncMessages = jest.fn(async (params: SyncMessagesParams) => {
		calls.push(params);
		const page = pages.shift();
		if (!page) throw new Error('no more pages');
		return page;
	});
	const decryptMessage = jest.fn(async (message: IMessage) =>
		undecryptable.has(message._id) ? message : ({ ...message, e2e: 'done' } as IMessage),
	);
	const writer = {
		remove: jest.fn(async (_ids: string[]) => undefined),
		flush: jest.fn(async (_options?: { throwOnError?: boolean }) => undefined),
	};

	const crawler = createSearchIndexCrawler({
		backend,
		syncMessages,
		decryptMessage,
		writer,
		now: () => NOW,
		pageSize: 2,
		maxAgeMs,
		maxPending,
		maxBackfillMessagesPerRoom,
		hasRoomKey,
		onError,
	});

	return { backend, crawler, calls, decryptMessage, writer, undecryptable };
};

const untilDoneCounting = async (step: () => Promise<{ done: boolean; indexed: number }>) => {
	let indexed = 0;
	for (let i = 0; i < 100; i++) {
		const result = await step();
		indexed += result.indexed;
		if (result.done) return indexed;
	}
	throw new Error('the crawler did not finish');
};

const crawlAgainst = async (
	server: SyncMessagesServerMock,
	{ clientClockOffsetMs = 0, maxAgeMs }: { clientClockOffsetMs?: number; maxAgeMs?: number } = {},
) => {
	const backend = createFakeSearchIndexBackend();
	await backend.open({ userId: 'u1' });

	const indexed = new Map<string, number>();
	const removedFromIndex: { ids: string[]; options?: { deleted?: boolean } }[] = [];
	const crawler = createSearchIndexCrawler({
		backend,
		syncMessages: (params) => server.syncMessages(params),
		decryptMessage: async (message) => {
			indexed.set(message._id, new Date(message._updatedAt).getTime());
			return { ...message, e2e: 'done' } as IMessage;
		},
		writer: {
			remove: async (ids, options) => {
				removedFromIndex.push({ ids, ...(options && { options }) });
				ids.forEach((id) => indexed.delete(id));
			},
			flush: async () => undefined,
		},
		now: () => server.now() + clientClockOffsetMs,
		pageSize: 100,
		maxAgeMs,
	});

	return { backend, crawler, indexed, removedFromIndex };
};

const untilDone = async (step: () => Promise<{ done: boolean; indexed: number }>) => {
	await untilDoneCounting(step);
};

describe('createSearchIndexCrawler', () => {
	describe('backfillRoomPage', () => {
		describe('rows indexed live before the first page', () => {
			const setupWithLiveRow = async (options: SetupOptions) => {
				const context = await setup(options);
				await context.backend.upsert([
					{ id: 'live', rid: 'room1', uid: 'u2', username: 'bob', ts: NOW - DAY, updatedAt: NOW - DAY, kind: 'text', body: 'secret' },
				]);
				return { ...context, isFound: async () => (await context.backend.search({ text: 'secret' })).length > 0 };
			};
			const firstPage = (): SyncMessagesPage => ({
				updated: [encrypted('m1', NOW - 1000)],
				deleted: [],
				cursor: { next: null, previous: null },
			});

			it('removes them, because no catch-up reads a delete from before that page', async () => {
				const { backend, crawler, writer, isFound } = await setupWithLiveRow({ pages: [firstPage()] });
				const removeRoom = jest.spyOn(backend, 'removeRoom');

				await crawler.backfillRoomPage('room1');

				expect(await isFound()).toBe(false);
				// The queued documents are sent first, so none of them comes back after the removal.
				expect(writer.flush.mock.invocationCallOrder[0]).toBeLessThan(removeRoom.mock.invocationCallOrder[0]);
			});

			it('forgets a message that waited for its key and is not in the page anymore, because it was deleted', async () => {
				const undecryptable = new Set(['deleted', 'm1']);
				const waiting = { updated: [encrypted('deleted', NOW - 2000)], deleted: [], cursor: { next: null, previous: null } };
				const { crawler } = await setup({ pages: [waiting, firstPage()], undecryptable });

				await crawler.backfillRoomPage('room1', { waitForKey: true });
				await crawler.backfillRoomPage('room1');

				expect(crawler.getPendingDecrypt('room1').map(({ _id }) => _id)).toEqual(['m1']);
			});

			it('keeps them when the server refuses the page', async () => {
				const { crawler, isFound } = await setupWithLiveRow({ pages: [] });

				await expect(crawler.backfillRoomPage('room1')).rejects.toThrow('no more pages');

				expect(await isFound()).toBe(true);
			});

			it('keeps them with a depth of 0, as the page does not index them again', async () => {
				const { crawler, isFound } = await setupWithLiveRow({ pages: [firstPage()], maxAgeMs: 0 });

				await crawler.backfillRoomPage('room1');

				expect(await isFound()).toBe(true);
			});

			it('keeps the rows of a room that has its first page already', async () => {
				const { backend, crawler, isFound } = await setupWithLiveRow({ pages: [firstPage()] });
				await backend.setRoomState('room1', { lastUpdate: NOW - DAY, backfillDone: false });

				await crawler.backfillRoomPage('room1');

				expect(await isFound()).toBe(true);
			});
		});

		it('asks for the newest page first, with a compound cursor at the start time', async () => {
			const { crawler, calls } = await setup({
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});

			await crawler.backfillRoomPage('room1');

			expect(calls).toEqual([{ roomId: 'room1', type: 'UPDATED', count: 2, previous: `${NOW}_` }]);
		});

		it('decrypts each message of the page through the E2E path, then flushes the writer', async () => {
			const { crawler, decryptMessage, writer } = await setup({
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});

			const result = await crawler.backfillRoomPage('room1');

			expect(decryptMessage.mock.calls.map(([message]) => message._id)).toEqual(['m3', 'm2']);
			expect(writer.flush.mock.invocationCallOrder.at(-1)).toBeGreaterThan(decryptMessage.mock.invocationCallOrder.at(-1) ?? 0);
			expect(result).toEqual({ done: false, indexed: 2 });
		});

		it('saves the cursor after each page, and the next page starts from it (a restart resumes there)', async () => {
			const { crawler, calls, backend } = await setup({
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{ updated: [encrypted('m1', NOW - 3000)], deleted: [], cursor: { next: null, previous: null } },
				],
			});

			await crawler.backfillRoomPage('room1');
			expect(await backend.getRoomState('room1')).toMatchObject({ backfillCursor: `${NOW - 2000}`, backfillDone: false });

			const result = await crawler.backfillRoomPage('room1');

			expect(calls[1]).toEqual({ roomId: 'room1', type: 'UPDATED', count: 2, previous: `${NOW - 2000}_` });
			expect(result).toEqual({ done: true, indexed: 1 });
			expect(await backend.getRoomState('room1')).toMatchObject({ backfillDone: true });
			// The backfill reached the first message of the room: no limit left messages out.
			expect(await backend.getRoomState('room1')).not.toHaveProperty('limitedSince');
		});

		it('saves the compound cursor that the server returns as it is, and sends it back unchanged', async () => {
			const { crawler, calls, backend } = await setup({
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000)],
						deleted: [],
						cursor: { next: `${NOW - 1000}_m3`, previous: `${NOW - 2000}_m2` },
					},
					{ updated: [encrypted('m1', NOW - 2000)], deleted: [], cursor: { next: null, previous: null } },
				],
			});

			await crawler.backfillRoomPage('room1');
			expect(await backend.getRoomState('room1')).toMatchObject({ backfillCursor: `${NOW - 2000}_m2`, backfillDone: false });

			await crawler.backfillRoomPage('room1');
			expect(calls[1]).toEqual({ roomId: 'room1', type: 'UPDATED', count: 2, previous: `${NOW - 2000}_m2` });
		});

		it.each([
			['a string', `${NOW - 2000}`],
			['a number', NOW - 2000],
		])('continues from a saved cursor of the old format (%s), with the same time as a compound cursor', async (_label, saved) => {
			const { crawler, calls, backend } = await setup({
				pages: [{ updated: [encrypted('m1', NOW - 3000)], deleted: [], cursor: { next: null, previous: null } }],
			});
			await backend.setRoomState('room1', { lastUpdate: NOW - 1000, backfillCursor: saved as string, backfillDone: false });

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: true, indexed: 1 });
			expect(calls).toEqual([{ roomId: 'room1', type: 'UPDATED', count: 2, previous: `${NOW - 2000}_` }]);
		});

		it('sets lastUpdate from the newest message of the first page, so the catch-up starts where the backfill started', async () => {
			const { crawler, backend } = await setup({
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});

			await crawler.backfillRoomPage('room1');

			expect((await backend.getRoomState('room1'))?.lastUpdate).toBe(NOW - 1000);
		});

		it('sets lastUpdate to 0 when the room has no messages, so the catch-up does not depend on the client clock', async () => {
			const { crawler, backend } = await setup({ pages: [{ updated: [], deleted: [], cursor: { next: null, previous: null } }] });

			const result = await crawler.backfillRoomPage('room1');

			expect(result).toEqual({ done: true, indexed: 0 });
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: 0, backfillDone: true });
		});

		it('does not call the server for a room whose backfill is done', async () => {
			const { crawler, calls, backend } = await setup();
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: true, indexed: 0 });
			expect(calls).toHaveLength(0);
		});

		it('stops at the depth limit', async () => {
			const { crawler, backend } = await setup({
				maxAgeMs: 30 * DAY,
				pages: [
					{
						updated: [encrypted('m2', NOW - 10 * DAY), encrypted('m1', NOW - 40 * DAY)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 40 * DAY}` },
					},
				],
			});

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: true, indexed: 1 });
			// Every message sent since the depth limit is indexed.
			expect(await backend.getRoomState('room1')).toMatchObject({
				backfillDone: true,
				limitedSince: NOW - 30 * DAY,
				limitedBy: { maxAgeMs: 30 * DAY },
			});
		});

		it('skips a message whose decrypt throws, reports it, and saves the progress of the page', async () => {
			const onError = jest.fn();
			const { crawler, decryptMessage, writer, backend } = await setup({
				onError,
				pages: [
					{
						updated: [encrypted('m2', NOW - 1000), encrypted('bad', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});
			const malformed = new Error('Invalid v1 ciphertext: too short for kid extraction');
			decryptMessage.mockImplementation(async (message: IMessage) => {
				if (message._id === 'bad') throw malformed;
				return { ...message, e2e: 'done' } as IMessage;
			});

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 1 });
			expect(onError).toHaveBeenCalledWith(malformed);
			expect(writer.flush).toHaveBeenCalledWith({ throwOnError: true });
			// The page moved on: the next request does not read the malformed message again.
			expect(await backend.getRoomState('room1')).toMatchObject({ backfillCursor: `${NOW - 2000}`, backfillDone: false });
			expect(crawler.countPendingDecrypt(new Set(['room1']))).toBe(0);
		});

		it('stops the backfill of a room at the message limit, and asks only for the messages left under it', async () => {
			const { crawler, calls, backend } = await setup({
				maxBackfillMessagesPerRoom: 3,
				pages: [
					{
						updated: [encrypted('m4', NOW - 1000), encrypted('m3', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{ updated: [encrypted('m2', NOW - 3000)], deleted: [], cursor: { next: null, previous: `${NOW - 3000}` } },
					{ updated: [encrypted('m5', NOW + 1000)], deleted: [], cursor: { next: null, previous: null } },
				],
			});

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 2 });
			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: true, indexed: 1 });
			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: true, indexed: 0 });
			// Every message sent since the oldest update of the last page is indexed.
			expect(await backend.getRoomState('room1')).toMatchObject({
				backfillDone: true,
				limitedSince: NOW - 3000,
				limitedBy: { maxMessages: 3 },
			});

			// The catch-up of new messages has no limit: it asks for full pages.
			await crawler.catchUpRoomPage('room1');
			expect(calls.map(({ type, count }) => [type, count])).toEqual([
				['UPDATED', 2],
				['UPDATED', 1],
				['UPDATED', 2],
			]);
		});

		it('counts toward the message limit only the encrypted messages it indexes or keeps for their key', async () => {
			const { crawler, decryptMessage, backend } = await setup({
				maxBackfillMessagesPerRoom: 3,
				pages: [
					{
						updated: [
							encrypted('m4', NOW - 1000),
							encrypted('bad', NOW - 1500),
							{
								_id: 'joined',
								rid: 'room1',
								t: 'uj',
								msg: '',
								u: { _id: 'u2', username: 'bob' },
								ts: new Date(NOW - 1600),
								_updatedAt: new Date(NOW - 1600),
							} as IMessage,
							encrypted('m3', NOW - 2000),
						],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{ updated: [encrypted('m2', NOW - 3000)], deleted: [], cursor: { next: null, previous: `${NOW - 3000}` } },
				],
			});
			decryptMessage.mockImplementation(async (message: IMessage) => {
				if (message._id === 'bad') throw new Error('Invalid v1 ciphertext: too short for kid extraction');
				return message.t === 'e2e' ? ({ ...message, e2e: 'done' } as IMessage) : message;
			});

			// The malformed message and the system message do not count: 2 of the 3 after the first page.
			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 2 });
			expect(await backend.getRoomState('room1')).toMatchObject({ backfillCount: 2, backfillDone: false });
			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: true, indexed: 1 });
			expect(await backend.getRoomState('room1')).toMatchObject({ backfillDone: true, limitedBy: { maxMessages: 3 } });
		});

		it('keeps the message count of a room in its state, so a new crawler stops at the same limit', async () => {
			const first = await setup({
				maxBackfillMessagesPerRoom: 3,
				pages: [
					{
						updated: [encrypted('m4', NOW - 1000), encrypted('m3', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});
			expect(await first.crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 2 });
			expect(await first.backend.getRoomState('room1')).toMatchObject({ backfillCount: 2, backfillDone: false });

			// A restart (login, settings change, lost rows) builds a new crawler on the same index.
			const calls: SyncMessagesParams[] = [];
			const restarted = createSearchIndexCrawler({
				backend: first.backend,
				syncMessages: async (params) => {
					calls.push(params);
					return { updated: [encrypted('m2', NOW - 3000)], deleted: [], cursor: { next: null, previous: `${NOW - 3000}` } };
				},
				decryptMessage: async (message) => ({ ...message, e2e: 'done' }) as IMessage,
				writer: first.writer,
				now: () => NOW,
				pageSize: 2,
				maxBackfillMessagesPerRoom: 3,
			});

			expect(await restarted.backfillRoomPage('room1')).toEqual({ done: true, indexed: 1 });
			expect(calls.map(({ count }) => count)).toEqual([1]);
			expect(await first.backend.getRoomState('room1')).toMatchObject({ backfillDone: true, limitedBy: { maxMessages: 3 } });
		});

		it.each([
			['a higher message limit', 5, true],
			['no message limit', undefined, true],
			['the same message limit', 3, false],
		] as const)('reads again from the newest message a room that a message limit stopped, with %s', async (_case, limit, reopened) => {
			const { crawler, calls, backend } = await setup({
				maxBackfillMessagesPerRoom: limit,
				pages: [{ updated: [encrypted('m4', NOW - 1000)], deleted: [], cursor: { next: null, previous: null } }],
			});
			const state = { lastUpdate: NOW, backfillDone: true, limitedSince: NOW - 3000, limitedBy: { maxMessages: 3 } };
			await backend.setRoomState('room1', state);

			expect(crawler.isBackfillDone(state)).toBe(!reopened);
			await crawler.backfillRoomPage('room1');

			expect(calls.map(({ previous }) => previous)).toEqual(reopened ? [`${NOW}_`] : []);
			expect(await backend.getRoomState('room1')).toEqual(reopened ? { lastUpdate: NOW, backfillDone: true } : state);
		});

		it('goes on from its last page, not from the newest message, a reopened room whose key is missing', async () => {
			const { crawler, calls, backend } = await setup({
				maxBackfillMessagesPerRoom: 5,
				pages: [
					{
						updated: [encrypted('m6', NOW - 1000), encrypted('m5', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{ updated: [encrypted('m4', NOW - 3000)], deleted: [], cursor: { next: null, previous: null } },
				],
				undecryptable: new Set(['m6', 'm5', 'm4']),
				hasRoomKey: async () => false,
			});
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true, limitedSince: NOW - 3000, limitedBy: { maxMessages: 3 } });

			await crawler.backfillRoomPage('room1', { waitForKey: false });
			expect(await crawler.backfillRoomPage('room1', { waitForKey: false })).toMatchObject({ done: true });

			expect(calls).toHaveLength(2);
			expect(calls[1].previous).not.toBe(calls[0].previous);
			expect(crawler.getPendingDecrypt('room1').map(({ _id }) => _id)).toEqual(['m6', 'm5', 'm4']);
		});

		it('has no message limit by default', async () => {
			const { crawler, calls } = await setup({
				pages: [
					{
						updated: [encrypted('m4', NOW - 1000), encrypted('m3', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{
						updated: [encrypted('m2', NOW - 3000), encrypted('m1', NOW - 4000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 4000}` },
					},
				],
			});

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 2 });
			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 2 });
			expect(calls.map(({ count }) => count)).toEqual([2, 2]);
		});

		it('applies the depth limit to the send time: an old message edited recently is not indexed', async () => {
			const { crawler, decryptMessage } = await setup({
				maxAgeMs: 30 * DAY,
				pages: [
					{
						updated: [encrypted('old-edited', NOW - 1000, { ts: new Date(NOW - 400 * DAY) }), encrypted('recent', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 1 });
			expect(decryptMessage.mock.calls.map(([message]) => message._id)).toEqual(['recent']);
		});

		it('keeps a message that it cannot decrypt (missing room key) in the pending set of its room', async () => {
			const { crawler } = await setup({
				undecryptable: new Set(['m2']),
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});

			const result = await crawler.backfillRoomPage('room1');

			expect(result).toEqual({ done: false, indexed: 1 });
			expect(crawler.getPendingDecrypt('room1').map((message) => message._id)).toEqual(['m2']);
		});

		it('removes a message that the server keeps as a deletion placeholder, so a live-indexed text of it is not found', async () => {
			const { crawler, writer } = await setup({
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000, { t: 'rm', msg: '' })],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 1 });
			expect(writer.remove).toHaveBeenCalledWith(['m2'], { throwOnError: true });
		});

		it('does not count a plain (not encrypted) message as indexed', async () => {
			const { crawler } = await setup({
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('sys', NOW - 2000, { t: 'uj', msg: 'alice' })],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 1 });
			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
		});
	});

	describe('catchUpRoomPage', () => {
		const noMore = { next: null, previous: null };

		it('does nothing for a room that the backfill has not started', async () => {
			const { crawler, calls } = await setup();

			expect(await crawler.catchUpRoomPage('room1')).toEqual({ done: true, indexed: 0, removed: 0 });
			expect(calls).toHaveLength(0);
		});

		it('pages the updated messages from the start of the lastUpdate millisecond, then the deleted ones', async () => {
			const { crawler, calls, backend, writer, decryptMessage } = await setup({
				pages: [
					{ updated: [encrypted('m4', NOW + 5000)], deleted: [], cursor: noMore },
					{ updated: [], deleted: [{ _id: 'm2', _deletedAt: new Date(NOW + 7000).toISOString() }], cursor: noMore },
				],
			});
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillCursor: 'c1', backfillDone: false });

			expect(await crawler.catchUpRoomPage('room1')).toEqual({ done: false, indexed: 1, removed: 0 });
			expect(await crawler.catchUpRoomPage('room1')).toEqual({ done: true, indexed: 0, removed: 1 });

			expect(calls).toEqual([
				{ roomId: 'room1', type: 'UPDATED', count: 2, next: `${NOW}_` },
				{ roomId: 'room1', type: 'DELETED', count: 2, next: `${NOW}_` },
			]);
			expect(decryptMessage.mock.calls.map(([message]) => message._id)).toEqual(['m4']);
			expect(writer.flush).toHaveBeenCalled();
			expect(writer.remove).toHaveBeenCalledWith(['m2'], { throwOnError: true });
		});

		it('moves lastUpdate to the newest update only after the last page, and keeps the backfill state', async () => {
			const { crawler, backend } = await setup({
				pages: [
					{ updated: [encrypted('m4', NOW + 5000)], deleted: [], cursor: noMore },
					{ updated: [], deleted: [{ _id: 'm2', _deletedAt: new Date(NOW + 7000).toISOString() }], cursor: noMore },
				],
			});
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillCursor: 'c1', backfillDone: false });

			await crawler.catchUpRoomPage('room1');
			expect((await backend.getRoomState('room1'))?.lastUpdate).toBe(NOW);

			await crawler.catchUpRoomPage('room1');
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW + 5000, backfillCursor: 'c1', backfillDone: false });
		});

		it('follows the next cursor that the server returns, as it is, until the server returns none', async () => {
			const { crawler, calls, backend } = await setup({
				pages: [
					{
						updated: [encrypted('m4', NOW + 1000), encrypted('m5', NOW + 2000)],
						deleted: [],
						cursor: { next: `${NOW + 2000}`, previous: `${NOW + 1000}` },
					},
					{ updated: [encrypted('m6', NOW + 3000)], deleted: [], cursor: noMore },
					{ updated: [], deleted: [], cursor: noMore },
				],
			});
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			await crawler.catchUpRoomPage('room1');
			await crawler.catchUpRoomPage('room1');
			expect(await crawler.catchUpRoomPage('room1')).toEqual({ done: true, indexed: 0, removed: 0 });

			expect(calls[1]).toEqual({ roomId: 'room1', type: 'UPDATED', count: 2, next: `${NOW + 2000}` });
			expect((await backend.getRoomState('room1'))?.lastUpdate).toBe(NOW + 3000);
		});

		it('removes a message that the server keeps as a deletion placeholder (shown deleted status) and drops it from the pending set', async () => {
			const placeholder = encrypted('m2', NOW + 3000, { t: 'rm', msg: '' });
			const { crawler, backend, writer, decryptMessage } = await setup({
				undecryptable: new Set(['m2']),
				pages: [
					{ updated: [encrypted('m4', NOW + 2000), placeholder], deleted: [], cursor: noMore },
					{ updated: [], deleted: [], cursor: noMore },
				],
			});
			crawler.addPendingDecrypt(encrypted('m2', NOW - 1000));
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			expect(await crawler.catchUpRoomPage('room1')).toEqual({ done: false, indexed: 1, removed: 1 });
			expect(await crawler.catchUpRoomPage('room1')).toEqual({ done: true, indexed: 0, removed: 0 });

			expect(writer.remove).toHaveBeenCalledWith(['m2'], { throwOnError: true });
			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
			expect(decryptMessage.mock.calls.map(([message]) => message._id)).not.toContain('m2');
			expect((await backend.getRoomState('room1'))?.lastUpdate).toBe(NOW + 3000);
		});

		it('does not move lastUpdate past a deletion placeholder whose remove the index rejected', async () => {
			const { crawler, backend, writer } = await setup({
				pages: [{ updated: [encrypted('m2', NOW + 3000, { t: 'rm', msg: '' })], deleted: [], cursor: noMore }],
			});
			writer.remove.mockRejectedValueOnce(new Error('index rejected the remove'));
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			await expect(crawler.catchUpRoomPage('room1')).rejects.toThrow('index rejected the remove');
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW, backfillDone: true });
		});

		it('keeps lastUpdate when nothing changed', async () => {
			const { crawler, backend } = await setup({
				pages: [
					{ updated: [], deleted: [], cursor: noMore },
					{ updated: [], deleted: [], cursor: noMore },
				],
			});
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			await crawler.catchUpRoomPage('room1');
			await crawler.catchUpRoomPage('room1');

			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW, backfillDone: true });
		});

		it('does not move lastUpdate when the server call fails, so the next catch-up asks again', async () => {
			const { crawler, backend } = await setup({ pages: [] });
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			await expect(crawler.catchUpRoomPage('room1')).rejects.toThrow();
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW, backfillDone: true });
		});
	});

	describe('waiting for the room key', () => {
		const noMore = { next: null, previous: null };

		it('keeps the backfill cursor when no message of the page decrypts, so the page is read again after the key arrives', async () => {
			const { crawler, backend, undecryptable } = await setup({
				pages: [
					{
						updated: [encrypted('m2', NOW - 1000), encrypted('m1', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{
						updated: [encrypted('m2', NOW - 1000), encrypted('m1', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
				undecryptable: new Set(['m1', 'm2']),
			});

			expect(await crawler.backfillRoomPage('room1', { waitForKey: true })).toEqual({ done: false, indexed: 0, waitingForKey: true });
			expect(await backend.getRoomState('room1')).toBeUndefined();
			expect(crawler.getPendingDecrypt('room1').map(({ _id }) => _id)).toEqual(['m2', 'm1']);

			undecryptable.clear();
			expect(await crawler.backfillRoomPage('room1', { waitForKey: true })).toEqual({ done: false, indexed: 2 });
			expect(await backend.getRoomState('room1')).toMatchObject({ backfillCursor: `${NOW - 2000}`, backfillDone: false });
		});

		it('does not wait for the key when some messages of the page decrypt, and does not save the cursor past the others', async () => {
			const { crawler, backend } = await setup({
				pages: [
					{
						updated: [encrypted('m2', NOW - 1000), encrypted('m1', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
				undecryptable: new Set(['m1']),
			});

			expect(await crawler.backfillRoomPage('room1', { waitForKey: true })).toEqual({ done: false, indexed: 1 });
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW - 1000, backfillDone: false });
		});

		it('saves the cursor past a message that fails while the room has its key, also when the job waits for keys', async () => {
			const { crawler, backend } = await setup({
				pages: [
					{
						updated: [encrypted('m2', NOW - 1000), encrypted('m1', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
				undecryptable: new Set(['m1']),
				hasRoomKey: async () => true,
			});

			expect(await crawler.backfillRoomPage('room1', { waitForKey: true })).toEqual({ done: false, indexed: 1 });
			expect(await backend.getRoomState('room1')).toMatchObject({ backfillCursor: `${NOW - 2000}` });
		});

		it('does not save lastUpdate past an update that waits for the room key when other updates of the page decrypt', async () => {
			const { crawler, backend } = await setup({
				pages: [
					{ updated: [encrypted('m5', NOW + 6000), encrypted('m4', NOW + 5000)], deleted: [], cursor: noMore },
					{ updated: [], deleted: [], cursor: noMore },
				],
				undecryptable: new Set(['m4']),
			});
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			await untilDone(() => crawler.catchUpRoomPage('room1', { waitForKey: true }));

			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW, backfillDone: true });
			expect(crawler.getPendingDecrypt('room1').map(({ _id }) => _id)).toEqual(['m4']);
		});

		it('keeps the catch-up cursor when no updated message decrypts', async () => {
			const { crawler, backend, calls, undecryptable } = await setup({
				pages: [
					{ updated: [encrypted('m4', NOW + 5000)], deleted: [], cursor: noMore },
					{ updated: [encrypted('m4', NOW + 5000)], deleted: [], cursor: noMore },
				],
				undecryptable: new Set(['m4']),
			});
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			expect(await crawler.catchUpRoomPage('room1', { waitForKey: true })).toEqual({
				done: false,
				indexed: 0,
				removed: 0,
				waitingForKey: true,
			});
			undecryptable.clear();
			expect(await crawler.catchUpRoomPage('room1', { waitForKey: true })).toEqual({ done: false, indexed: 1, removed: 0 });
			expect(calls.map(({ type, next }) => [type, next])).toEqual([
				['UPDATED', `${NOW}_`],
				['UPDATED', `${NOW}_`],
			]);
		});

		it('does not save the backfill cursor past a page whose messages stay pending without the key, so a restart reads it again', async () => {
			const { crawler, backend, calls } = await setup({
				pages: [
					{
						updated: [encrypted('m4', NOW - 1000), encrypted('m3', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{ updated: [encrypted('m2', NOW - 3000), encrypted('m1', NOW - 4000)], deleted: [], cursor: noMore },
				],
				undecryptable: new Set(['m4', 'm3']),
			});

			expect(await crawler.backfillRoomPage('room1', { waitForKey: false })).toEqual({ done: false, indexed: 0 });
			expect(await crawler.backfillRoomPage('room1', { waitForKey: false })).toEqual({ done: true, indexed: 2 });
			expect(await crawler.backfillRoomPage('room1', { waitForKey: false })).toEqual({ done: true, indexed: 0 });

			expect(calls.map(({ previous }) => previous)).toEqual([`${NOW}_`, `${NOW - 2000}_`]);
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW - 1000, backfillDone: false });
		});

		it('saves the backfill progress past messages that fail while the room has its key, because their old key does not come back', async () => {
			const { crawler, backend } = await setup({
				pages: [
					{
						updated: [encrypted('m4', NOW - 1000), encrypted('m3', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{ updated: [encrypted('m2', NOW - 3000), encrypted('m1', NOW - 4000)], deleted: [], cursor: noMore },
				],
				undecryptable: new Set(['m4', 'm3']),
				hasRoomKey: async () => true,
			});

			await crawler.backfillRoomPage('room1', { waitForKey: false });
			expect(await backend.getRoomState('room1')).toEqual({
				lastUpdate: NOW - 1000,
				backfillCursor: `${NOW - 2000}`,
				backfillCount: 2,
				backfillDone: false,
			});

			await crawler.backfillRoomPage('room1', { waitForKey: false });
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW - 1000, backfillDone: true });
		});

		it('does not save lastUpdate past updates that stay pending without the key, so a restart reads them again', async () => {
			const { crawler, backend, calls } = await setup({
				pages: [
					{ updated: [encrypted('m4', NOW + 5000)], deleted: [], cursor: noMore },
					{ updated: [], deleted: [], cursor: noMore },
					{ updated: [], deleted: [], cursor: noMore },
					{ updated: [], deleted: [], cursor: noMore },
				],
				undecryptable: new Set(['m4']),
			});
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			await untilDone(() => crawler.catchUpRoomPage('room1', { waitForKey: false }));
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW, backfillDone: true });
			expect(crawler.getPendingDecrypt('room1').map(({ _id }) => _id)).toEqual(['m4']);

			// The next catch-up of the session starts after the updates that it already read.
			await untilDone(() => crawler.catchUpRoomPage('room1'));
			expect(calls[2].next).toBe(`${NOW + 5000}_`);
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW, backfillDone: true });
		});
	});

	describe('failed removals', () => {
		it('does not move lastUpdate past deletes that the index failed to remove, so the next catch-up removes them', async () => {
			const noMore = { next: null, previous: null };
			const deleted = { updated: [], deleted: [{ _id: 'm2', _deletedAt: new Date(NOW + 2000).toISOString() }], cursor: noMore };
			const { crawler, backend, writer, calls } = await setup({
				pages: [{ updated: [encrypted('m4', NOW + 3000)], deleted: [], cursor: noMore }, deleted, deleted],
			});
			writer.remove.mockRejectedValueOnce(new Error('remove failed'));
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });

			await crawler.catchUpRoomPage('room1');
			await expect(crawler.catchUpRoomPage('room1')).rejects.toThrow('remove failed');

			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW, backfillDone: true });

			expect(await crawler.catchUpRoomPage('room1')).toEqual({ done: true, indexed: 0, removed: 1 });
			expect(calls.map(({ type }) => type)).toEqual(['UPDATED', 'DELETED', 'DELETED']);
			expect(writer.remove).toHaveBeenCalledTimes(2);
			expect(writer.remove).toHaveBeenLastCalledWith(['m2'], { throwOnError: true });
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW + 3000, backfillDone: true });
		});
	});

	describe('failed writes', () => {
		it('does not save the backfill state of a page whose documents the index rejected, so the page is read again', async () => {
			const page = (): SyncMessagesPage => ({
				updated: [encrypted('m2', NOW - 1000), encrypted('m1', NOW - 2000)],
				deleted: [],
				cursor: { next: null, previous: null },
			});
			const { crawler, backend, writer } = await setup({ pages: [page(), page()] });
			writer.flush.mockRejectedValueOnce(new Error('write failed'));

			await expect(crawler.backfillRoomPage('room1')).rejects.toThrow('write failed');
			expect(await backend.getRoomState('room1')).toBeUndefined();

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: true, indexed: 2 });
			expect(writer.flush).toHaveBeenLastCalledWith({ throwOnError: true });
		});

		it('keeps a message pending when the index rejected it after its key arrived', async () => {
			const undecryptable = new Set(['m2']);
			const { crawler, writer } = await setup({
				undecryptable,
				pages: [{ updated: [encrypted('m2', NOW - 2000)], deleted: [], cursor: { next: null, previous: null } }],
			});
			await crawler.backfillRoomPage('room1');
			undecryptable.clear();
			writer.flush.mockRejectedValueOnce(new Error('write failed'));

			await expect(crawler.retryPendingDecrypt('room1')).rejects.toThrow('write failed');
			expect(crawler.getPendingDecrypt('room1').map(({ _id }) => _id)).toEqual(['m2']);

			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 1 });
			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
		});
	});

	describe('pending messages added during the flush', () => {
		const page = (): SyncMessagesPage => ({ updated: [encrypted('m2', NOW - 2000)], deleted: [], cursor: { next: null, previous: null } });

		it('keeps a newer version of a message pending when the live client failed to decrypt it during the flush', async () => {
			const { crawler, writer } = await setup({ pages: [page()] });
			writer.flush.mockImplementationOnce(async () => {
				crawler.addPendingDecrypt(encrypted('m2', NOW - 1000));
			});

			await crawler.backfillRoomPage('room1');

			expect(crawler.getPendingDecrypt('room1').map((message) => new Date(message._updatedAt).getTime())).toEqual([NOW - 1000]);
		});

		it('drops a pending copy of the version that the page decrypted', async () => {
			const { crawler, writer } = await setup({ pages: [page()] });
			writer.flush.mockImplementationOnce(async () => {
				crawler.addPendingDecrypt(encrypted('m2', NOW - 2000));
			});

			await crawler.backfillRoomPage('room1');

			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
		});
	});

	describe('backfill count', () => {
		it('does not count a page whose state failed to save, so the page read again does not use up the limit', async () => {
			const page = (): SyncMessagesPage => ({
				updated: [encrypted('m2', NOW - 1000), encrypted('m1', NOW - 2000)],
				deleted: [],
				cursor: { next: null, previous: `${NOW - 2000}` },
			});
			const { crawler, backend, calls } = await setup({ pages: [page(), page(), page()], maxBackfillMessagesPerRoom: 4 });
			const setRoomState = jest.spyOn(backend, 'setRoomState').mockRejectedValueOnce(new Error('state failed'));

			await expect(crawler.backfillRoomPage('room1')).rejects.toThrow('state failed');
			setRoomState.mockRestore();
			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: false, indexed: 2 });
			await crawler.backfillRoomPage('room1');

			expect(calls.map(({ count }) => count)).toEqual([2, 2, 2]);
		});
	});

	describe('retryPendingDecrypt', () => {
		it('saves the time of a catch-up that was still running when the key arrived', async () => {
			const undecryptable = new Set(['m1']);
			const { crawler, backend } = await setup({
				pages: [
					{ updated: [encrypted('m1', 2000), encrypted('m2', 3000)], deleted: [], cursor: { next: '3000_m2', previous: null } },
					{ updated: [encrypted('m3', 4000)], deleted: [], cursor: { next: null, previous: null } },
					{ updated: [], deleted: [], cursor: { next: null, previous: null } },
				],
				undecryptable,
				hasRoomKey: async () => undecryptable.size === 0,
			});
			await backend.setRoomState('room1', { lastUpdate: 1000, backfillDone: true });

			await crawler.catchUpRoomPage('room1', { waitForKey: true });
			undecryptable.clear();
			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 1 });
			await untilDoneCounting(() => crawler.catchUpRoomPage('room1', { waitForKey: true }));

			expect((await backend.getRoomState('room1'))?.lastUpdate).toBe(4000);
		});

		it('indexes the pending messages of the room when its key arrives, with no server call', async () => {
			const undecryptable = new Set(['m2']);
			const { crawler, calls, decryptMessage, writer } = await setup({
				undecryptable,
				pages: [
					{
						updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
				],
			});
			await crawler.backfillRoomPage('room1');
			undecryptable.clear();
			decryptMessage.mockClear();
			writer.flush.mockClear();

			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 1 });

			expect(calls).toHaveLength(1);
			expect(decryptMessage.mock.calls.map(([message]) => message._id)).toEqual(['m2']);
			expect(writer.flush).toHaveBeenCalledTimes(1);
			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
		});

		it('keeps a message pending while its key is still missing', async () => {
			const { crawler } = await setup({
				undecryptable: new Set(['m2']),
				pages: [{ updated: [encrypted('m2', NOW - 2000)], deleted: [], cursor: { next: null, previous: null } }],
			});
			await crawler.backfillRoomPage('room1');

			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 0 });
			expect(crawler.getPendingDecrypt('room1').map((message) => message._id)).toEqual(['m2']);
		});

		it('keeps a message pending when the client decrypt reports a missing room key, and indexes it when the key arrives', async () => {
			const { crawler, decryptMessage } = await setup({
				pages: [{ updated: [encrypted('m2', NOW - 2000)], deleted: [], cursor: { next: null, previous: null } }],
			});
			// The client decrypt sets e2e 'done' even when the key is missing; the flag tells the two cases apart.
			decryptMessage.mockImplementation(
				async (message: IMessage) => ({ ...message, msg: 'placeholder', e2e: 'done', decryptFailed: true }) as IMessage,
			);
			await crawler.backfillRoomPage('room1');
			expect(crawler.getPendingDecrypt('room1').map((message) => message._id)).toEqual(['m2']);

			decryptMessage.mockImplementation(async (message: IMessage) => ({ ...message, e2e: 'done' }) as IMessage);
			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 1 });
			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
		});

		const noMore = { next: null, previous: null };

		it('saves the progress kept in memory once the room has its key, so the next start does not read the room again', async () => {
			let hasKey = false;
			const { crawler, backend } = await setup({
				pages: [
					{ updated: [encrypted('m3', NOW - 1000), encrypted('m2', NOW - 2000)], deleted: [], cursor: noMore },
					{ updated: [encrypted('m4', NOW + 5000)], deleted: [], cursor: noMore },
					{ updated: [], deleted: [], cursor: noMore },
				],
				undecryptable: new Set(['m2', 'm4']),
				hasRoomKey: async () => hasKey,
			});
			await crawler.backfillRoomPage('room1', { waitForKey: false });
			await untilDone(() => crawler.catchUpRoomPage('room1', { waitForKey: false }));
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW - 1000, backfillDone: false });

			// A key without the old one: m2 and m4 still fail, and they never decrypt in this room.
			hasKey = true;
			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 0 });
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW + 5000, backfillDone: true });
		});

		it('does not save the room as done when the pending limit dropped some of its messages, and reads them again', async () => {
			let hasKey = false;
			const { crawler, backend, calls, undecryptable } = await setup({
				pages: [
					{
						updated: [encrypted('m4', NOW - 1000), encrypted('m3', NOW - 2000)],
						deleted: [],
						cursor: { next: null, previous: `${NOW - 2000}` },
					},
					{ updated: [encrypted('m2', NOW - 3000), encrypted('m1', NOW - 4000)], deleted: [], cursor: noMore },
					{ updated: [encrypted('m4', NOW - 1000), encrypted('m3', NOW - 2000)], deleted: [], cursor: noMore },
				],
				undecryptable: new Set(['m4', 'm3', 'm2', 'm1']),
				maxPending: 2,
				hasRoomKey: async () => hasKey,
			});
			await untilDone(() => crawler.backfillRoomPage('room1', { waitForKey: false }));
			// The cap dropped the newest messages, m4 and m3.
			expect(crawler.getPendingDecrypt('room1').map(({ _id }) => _id)).toEqual(['m2', 'm1']);

			hasKey = true;
			undecryptable.clear();
			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 2, readAgain: true });
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW - 1000, backfillDone: false });

			expect(await crawler.backfillRoomPage('room1')).toEqual({ done: true, indexed: 2 });
			expect(calls.at(-1)?.previous).toBe(`${NOW}_`);
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW - 1000, backfillDone: true });
		});

		it('reads the room again when its key arrives between two catch-up pages after the pending limit dropped some of its messages', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u1' });
			await backend.setRoomState('room1', { lastUpdate: NOW, backfillDone: true });
			['m1', 'm2', 'm3', 'm4'].forEach((id) => server.send(id, 'room1'));

			let hasKey = false;
			const indexed = new Set<string>();
			const crawler = createSearchIndexCrawler({
				backend,
				syncMessages: (params) => server.syncMessages(params),
				decryptMessage: async (message) => {
					if (!hasKey) return message;
					indexed.add(message._id);
					return { ...message, e2e: 'done' } as IMessage;
				},
				writer: { remove: async () => undefined, flush: async () => undefined },
				now: () => server.now(),
				pageSize: 2,
				maxPending: 1,
				hasRoomKey: async () => hasKey,
			});

			// The first page fails to decrypt, and the limit drops m1.
			expect(await crawler.catchUpRoomPage('room1', { waitForKey: false })).toMatchObject({ done: false });
			expect(crawler.getPendingDecrypt('room1').map(({ _id }) => _id)).toEqual(['m2']);

			hasKey = true;
			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 1, readAgain: true });
			await untilDone(() => crawler.catchUpRoomPage('room1'));

			expect([...indexed].sort()).toEqual(['m1', 'm2', 'm3', 'm4']);
			expect(await backend.getRoomState('room1')).toEqual({ lastUpdate: NOW + 4, backfillDone: true });
		});
	});

	describe('addPendingDecrypt', () => {
		it('caps the pending set and drops the oldest entries first, so messages that never decrypt cannot grow memory without limit', async () => {
			const { crawler } = await setup({ maxPending: 3 });

			for (let i = 1; i <= 5; i++) crawler.addPendingDecrypt(encrypted(`m${i}`, NOW - 1000));

			expect(crawler.getPendingDecrypt('room1').map((message) => message._id)).toEqual(['m3', 'm4', 'm5']);
		});

		it('counts the cap across rooms', async () => {
			const { crawler } = await setup({ maxPending: 2 });

			crawler.addPendingDecrypt(encrypted('a1', NOW - 1000, { rid: 'roomA' }));
			crawler.addPendingDecrypt(encrypted('b1', NOW - 1000, { rid: 'roomB' }));
			crawler.addPendingDecrypt(encrypted('b2', NOW - 1000, { rid: 'roomB' }));

			expect(crawler.getPendingDecrypt('roomA')).toEqual([]);
			expect(crawler.getPendingDecrypt('roomB').map((message) => message._id)).toEqual(['b1', 'b2']);
		});

		it('counts the pending messages of only the given rooms', async () => {
			const { crawler } = await setup();

			crawler.addPendingDecrypt(encrypted('a1', NOW - 1000, { rid: 'roomA' }));
			crawler.addPendingDecrypt(encrypted('b1', NOW - 1000, { rid: 'roomB' }));
			crawler.addPendingDecrypt(encrypted('b2', NOW - 1000, { rid: 'roomB' }));
			crawler.addPendingDecrypt(encrypted('c1', NOW - 1000, { rid: 'roomC' }));

			expect(crawler.countPendingDecrypt(new Set(['roomA', 'roomB']))).toBe(3);
			expect(crawler.countPendingDecrypt(new Set(['roomC']))).toBe(1);
			expect(crawler.countPendingDecrypt(new Set())).toBe(0);
		});

		it('keeps at most 5000 pending messages by default, across rooms, when 6000 never decrypt in a backfill', async () => {
			// 60 pages of 100 messages in two rooms, newest first, as a backfill of a room whose old key is lost.
			const pageOf = (rid: string, start: number) => ({
				updated: Array.from({ length: 100 }, (_, i) => encrypted(`${rid}-${start + i}`, NOW - (start + i) * 1000, { rid })),
				deleted: [],
				cursor: { next: null, previous: `${NOW - (start + 99) * 1000}` },
			});
			const pages = [
				...Array.from({ length: 30 }, (_, p) => pageOf('roomA', p * 100)),
				...Array.from({ length: 30 }, (_, p) => pageOf('roomB', p * 100)),
			];
			const undecryptable = new Set(pages.flatMap((page) => page.updated.map((message) => message._id)));
			const { crawler } = await setup({ pages, undecryptable });

			for (let p = 0; p < 30; p++) await crawler.backfillRoomPage('roomA');
			for (let p = 0; p < 30; p++) await crawler.backfillRoomPage('roomB');

			const pendingA = crawler.getPendingDecrypt('roomA').map((message) => message._id);
			const pendingB = crawler.getPendingDecrypt('roomB').map((message) => message._id);
			expect(pendingA.length + pendingB.length).toBe(5000);
			// The first 1000 kept (the newest of roomA) are dropped first.
			expect(pendingA).toHaveLength(2000);
			expect(pendingA[0]).toBe('roomA-1000');
			expect(pendingB).toHaveLength(3000);
			expect(pendingB.at(-1)).toBe('roomB-2999');
		});

		it('indexes a message added after the drop when its key arrives', async () => {
			const { crawler } = await setup({ maxPending: 2 });
			for (let i = 1; i <= 4; i++) crawler.addPendingDecrypt(encrypted(`m${i}`, NOW - 1000));

			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 2 });
			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
		});

		it('keeps a live message that failed to decrypt pending in its room, and indexes it when the key arrives', async () => {
			const { crawler, calls, decryptMessage } = await setup();

			crawler.addPendingDecrypt(encrypted('m5', NOW - 1000));

			expect(crawler.getPendingDecrypt('room1').map((message) => message._id)).toEqual(['m5']);
			expect(await crawler.retryPendingDecrypt('room1')).toEqual({ indexed: 1 });
			expect(decryptMessage.mock.calls.map(([message]) => message._id)).toEqual(['m5']);
			expect(calls).toHaveLength(0);
			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
		});
	});

	describe('forgetRoom', () => {
		it('drops the pending messages of the room', async () => {
			const { crawler } = await setup({
				undecryptable: new Set(['m2']),
				pages: [{ updated: [encrypted('m2', NOW - 2000)], deleted: [], cursor: { next: null, previous: null } }],
			});
			await crawler.backfillRoomPage('room1');

			crawler.forgetRoom('room1');

			expect(crawler.getPendingDecrypt('room1')).toEqual([]);
		});
	});

	describe.each([
		['a server with compound cursors', true],
		['an older server with time-only cursors', false],
	])('against the chat.syncMessages paging rules of %s', (_server, compoundCursors) => {
		const MINUTE = 60 * 1000;
		const ROOM = 'room1';

		const withHistory = () => {
			const server = createSyncMessagesServerMock({ startAt: NOW, compoundCursors });
			for (let i = 0; i < 250; i++) server.addHistory(`h${i}`, ROOM, NOW - 30 * DAY + i * 60 * MINUTE);
			// Sent less than 10 minutes ago: newer than a client clock that is 10 minutes behind.
			for (let i = 0; i < 5; i++) server.addHistory(`recent${i}`, ROOM, NOW - 5 * MINUTE + i * 1000);
			return server;
		};

		describe.each([
			['10 minutes ahead', 10 * MINUTE],
			['10 minutes behind', -10 * MINUTE],
		])('first backfill with the client clock %s', (_label, offset) => {
			it('loses 0 messages, also the ones sent, edited and deleted while it runs', async () => {
				const server = withHistory();
				const { crawler, indexed } = await crawlAgainst(server, { clientClockOffsetMs: offset });

				await crawler.backfillRoomPage(ROOM);
				server.advance(MINUTE);
				server.send('during1', ROOM);
				server.edit('h10');
				server.remove('h20');
				await untilDone(() => crawler.backfillRoomPage(ROOM));

				server.advance(MINUTE);
				server.send('after1', ROOM);
				server.edit('h30');
				server.remove('during1');
				await untilDone(() => crawler.catchUpRoomPage(ROOM));

				expect(indexed).toEqual(server.liveVersions(ROOM));
			});

			it('loses 0 messages of a room that was empty at the first backfill', async () => {
				const server = createSyncMessagesServerMock({ startAt: NOW, compoundCursors });
				const { crawler, indexed } = await crawlAgainst(server, { clientClockOffsetMs: offset });

				await untilDone(() => crawler.backfillRoomPage(ROOM));
				server.advance(MINUTE);
				server.send('first', ROOM);
				await untilDone(() => crawler.catchUpRoomPage(ROOM));

				expect(indexed).toEqual(server.liveVersions(ROOM));
			});
		});

		it('indexes a message that arrived during the first history request again with the next catch-up', async () => {
			const server = withHistory();
			const { backend, crawler, indexed } = await crawlAgainst(server);
			const { syncMessages } = server;
			jest.spyOn(server, 'syncMessages').mockImplementationOnce(async (params) => {
				const page = await syncMessages(params);
				server.send('live', ROOM);
				await backend.upsert([
					{ id: 'live', rid: ROOM, uid: 'u2', username: 'bob', ts: NOW, updatedAt: NOW, kind: 'text', body: 'secret' },
				]);
				return page;
			});

			await untilDone(() => crawler.backfillRoomPage(ROOM));
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect(indexed).toEqual(server.liveVersions(ROOM));
		});

		it('keeps a message sent after the catch-up read the updates and before it read a later delete', async () => {
			const server = withHistory();
			const { crawler, indexed } = await crawlAgainst(server);
			await untilDone(() => crawler.backfillRoomPage(ROOM));

			server.advance(MINUTE);
			await crawler.catchUpRoomPage(ROOM);
			server.send('late', ROOM);
			server.remove('h1');
			await untilDone(() => crawler.catchUpRoomPage(ROOM));
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect(indexed).toEqual(server.liveVersions(ROOM));
		});

		it('never sends a sync call without a cursor, also for a catch-up that spans many pages', async () => {
			const server = withHistory();
			const { crawler, indexed } = await crawlAgainst(server);

			await untilDone(() => crawler.backfillRoomPage(ROOM));
			server.advance(DAY);
			for (let i = 0; i < 250; i++) server.send(`offline${i}`, ROOM);
			for (let i = 0; i < 150; i++) server.remove(`h${i}`);
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect(indexed).toEqual(server.liveVersions(ROOM));
			expect(server.calls.length).toBeGreaterThan(6);
			for (const call of server.calls) {
				expect(call).not.toHaveProperty('lastUpdate');
				expect(Boolean(call.next) !== Boolean(call.previous)).toBe(true);
				expect(call.count).toBe(100);
			}
		});
	});

	describe('against a server with compound cursors, with messages that share one millisecond', () => {
		const ROOM = 'room1';

		it('loses 0 messages when a page boundary falls inside one millisecond', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			for (let i = 0; i < 250; i++) server.addHistory(`same${String(i).padStart(3, '0')}`, ROOM, NOW - DAY);
			const { crawler, indexed } = await crawlAgainst(server);

			await untilDone(() => crawler.backfillRoomPage(ROOM));
			server.advance(1000);
			server.send('after', ROOM);
			for (let i = 0; i < 250; i++) server.sendInSameMillisecond(`burst${String(i).padStart(3, '0')}`, ROOM);
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect(indexed).toEqual(server.liveVersions(ROOM));
			expect(server.calls.slice(1).every((call) => (call.next ?? call.previous)?.includes('_'))).toBe(true);
		});

		it('starts the catch-up at the start of the lastUpdate millisecond, and does not count its messages as new', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			server.addHistory('a', ROOM, NOW - DAY);
			server.addHistory('b', ROOM, NOW - DAY);
			const { crawler, indexed } = await crawlAgainst(server);
			await untilDone(() => crawler.backfillRoomPage(ROOM));

			server.advance(1000);
			const first = await untilDoneCounting(() => crawler.catchUpRoomPage(ROOM));
			const second = await untilDoneCounting(() => crawler.catchUpRoomPage(ROOM));

			const catchUpCalls = server.calls.filter((call) => call.next);
			expect(catchUpCalls.slice(0, 2).map(({ type, next }) => ({ type, next }))).toEqual([
				{ type: 'UPDATED', next: `${NOW - DAY}_` },
				{ type: 'DELETED', next: `${NOW - DAY}_` },
			]);
			expect([first, second]).toEqual([0, 0]);
			expect(indexed).toEqual(server.liveVersions(ROOM));
		});

		for (const [order, id] of [
			['before', 'a0'],
			['after', 'zz'],
		] as const) {
			it(`indexes a message written in the lastUpdate millisecond after the catch-up read it, when its _id sorts ${order} the read one`, async () => {
				const server = createSyncMessagesServerMock({ startAt: NOW });
				server.addHistory('h1', ROOM, NOW - DAY);
				const { crawler, indexed } = await crawlAgainst(server);
				await untilDone(() => crawler.backfillRoomPage(ROOM));

				server.advance(1000);
				server.send('m1', ROOM);
				await untilDone(() => crawler.catchUpRoomPage(ROOM));
				server.sendInSameMillisecond(id, ROOM);
				await untilDone(() => crawler.catchUpRoomPage(ROOM));

				expect(indexed.get(id)).toBe(server.now());
				expect(indexed).toEqual(server.liveVersions(ROOM));
			});
		}

		it('does not index an old message whose edit is lastUpdate when the depth limit excludes it', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			server.addHistory('old', ROOM, NOW - 10 * DAY);
			server.addHistory('recent', ROOM, NOW - DAY);
			server.edit('old');
			server.advance(1000);
			const { backend, crawler, indexed } = await crawlAgainst(server, { maxAgeMs: 5 * DAY });
			await untilDone(() => crawler.backfillRoomPage(ROOM));
			expect((await backend.getRoomState(ROOM))?.lastUpdate).toBe(server.liveVersions(ROOM).get('old'));

			server.advance(1000);
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect([...indexed.keys()]).toEqual(['recent']);
		});

		it('keeps a new message with a depth of 0: the backfill indexes no history, and the catch-up does not remove it', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			server.addHistory('old', ROOM, NOW - DAY);
			const { crawler, indexed, removedFromIndex } = await crawlAgainst(server, { maxAgeMs: 0 });
			await untilDone(() => crawler.backfillRoomPage(ROOM));
			expect(indexed.size).toBe(0);

			server.advance(1000);
			server.send('new', ROOM);
			server.advance(1000);
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect([...indexed.keys()]).toEqual(['new']);
			expect(removedFromIndex).toEqual([]);
		});

		it('removes a message from the index when its edit arrives after the message passed the depth limit', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			server.addHistory('aging', ROOM, NOW - DAY);
			const { crawler, indexed, removedFromIndex } = await crawlAgainst(server, { maxAgeMs: 5 * DAY });
			await untilDone(() => crawler.backfillRoomPage(ROOM));
			expect(indexed.has('aging')).toBe(true);

			server.advance(10 * DAY);
			server.edit('aging');
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect(indexed.has('aging')).toBe(false);
			expect(removedFromIndex).toEqual([{ ids: ['aging'], options: { deleted: false, throwOnError: true } }]);
		});

		it('reads every edit of one millisecond, also past a page boundary', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW, advanceOnWrite: false });
			for (let i = 0; i < 250; i++) server.addHistory(`h${String(i).padStart(3, '0')}`, ROOM, NOW - DAY);
			const { crawler, indexed } = await crawlAgainst(server);
			await untilDone(() => crawler.backfillRoomPage(ROOM));

			server.advance(1000);
			for (let i = 0; i < 250; i++) server.edit(`h${String(i).padStart(3, '0')}`);
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect(indexed).toEqual(server.liveVersions(ROOM));
			expect(new Set(indexed.values())).toEqual(new Set([server.now()]));
		});

		it('removes every message deleted in one millisecond, also past a page boundary', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW, advanceOnWrite: false });
			for (let i = 0; i < 250; i++) server.addHistory(`h${String(i).padStart(3, '0')}`, ROOM, NOW - DAY);
			const { crawler, indexed } = await crawlAgainst(server);
			await untilDone(() => crawler.backfillRoomPage(ROOM));
			expect(indexed.size).toBe(250);

			server.advance(1000);
			for (let i = 0; i < 250; i++) server.remove(`h${String(i).padStart(3, '0')}`);
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect(indexed.size).toBe(0);
		});

		it('indexes a message sent in the millisecond after the newest history row with a depth of 0', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			server.addHistory('old', ROOM, NOW - 1);
			const { crawler, indexed } = await crawlAgainst(server, { maxAgeMs: 0 });
			await untilDone(() => crawler.backfillRoomPage(ROOM));
			expect(indexed.size).toBe(0);

			server.sendInSameMillisecond('new', ROOM);
			await untilDone(() => crawler.catchUpRoomPage(ROOM));

			expect([...indexed.keys()]).toEqual(['new']);
		});

		it('continues a backfill from a saved cursor of the old format and loses 0 messages', async () => {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			for (let i = 0; i < 250; i++) server.addHistory(`h${String(i).padStart(3, '0')}`, ROOM, NOW - DAY - (i % 50));
			const { backend, crawler, indexed } = await crawlAgainst(server);
			// A page from before compound cursors indexed the messages from NOW - DAY - 9 on and saved a bare time.
			await backend.setRoomState(ROOM, { lastUpdate: NOW - DAY, backfillCursor: `${NOW - DAY - 9}`, backfillDone: false });
			for (const [id, at] of server.liveVersions(ROOM)) if (at >= NOW - DAY - 9) indexed.set(id, at);

			await untilDone(() => crawler.backfillRoomPage(ROOM));

			expect(indexed).toEqual(server.liveVersions(ROOM));
			expect(server.calls[0].previous).toBe(`${NOW - DAY - 9}_`);
		});
	});
});
