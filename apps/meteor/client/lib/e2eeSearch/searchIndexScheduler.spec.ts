import type { IMessage } from '@rocket.chat/core-typings';

import { createFakeSearchIndexBackend } from '../../../tests/mocks/client/fakeSearchIndexBackend';
import { createSyncMessagesServerMock } from '../../../tests/mocks/client/syncMessagesServerMock';
import type { AnySyncMessagesParams } from '../../../tests/mocks/client/syncMessagesServerMock';
import { createSearchIndexCrawler } from './searchIndexCrawler';
import type { SyncMessagesRateLimit } from './searchIndexCrawler';
import { createSearchIndexScheduler, DEFAULT_PAUSE_MS } from './searchIndexScheduler';
import type { SearchIndexRoom } from './searchIndexScheduler';

const NOW = Date.parse('2026-10-26T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const REQUEST_MS = 50;
const PAUSE_MS = 1000;
const PAGE_SIZE = 10;

/** An HTTP error as `fetch` reports it: the `Response`, with its status, headers and JSON body. */
const httpError = (status: number, headers: Record<string, string> = {}, body: unknown = { success: false }) => {
	const response = {
		status,
		headers: { get: (name: string) => headers[name] ?? null },
		json: async () => body,
		clone: () => response,
	};
	return response;
};

type SetupOptions = {
	rooms: SearchIndexRoom[];
	messagesPerRoom?: number;
	random?: () => number;
	/** Uses the scheduler's own pause between requests instead of the short one of these specs. */
	defaultPause?: boolean;
	/** Uses the scheduler's own back-off delays instead of the short ones of these specs. */
	defaultBackoff?: boolean;
	maxPending?: number;
	/** Makes `hasRoomKey` true for a room without a missing key. By default no room has its key. */
	roomKeys?: boolean;
};

const setup = async ({
	rooms,
	messagesPerRoom = 25,
	random = () => 0.5,
	defaultPause = false,
	defaultBackoff = false,
	maxPending,
	roomKeys = false,
}: SetupOptions) => {
	const server = createSyncMessagesServerMock({ startAt: NOW });
	for (const { rid } of rooms) {
		for (let i = 0; i < messagesPerRoom; i++) server.addHistory(`${rid}-m${i}`, rid, NOW - 100 * HOUR + i * HOUR);
	}

	const backend = createFakeSearchIndexBackend();
	await backend.open({ userId: 'u1' });
	const removeRoom = jest.spyOn(backend, 'removeRoom');

	const failures: unknown[] = [];
	const requests: { at: number; params: AnySyncMessagesParams }[] = [];
	let inFlight = 0;
	let maxInFlight = 0;
	const syncMessages = jest.fn(async (params: AnySyncMessagesParams) => {
		requests.push({ at: Date.now(), params });
		inFlight++;
		maxInFlight = Math.max(maxInFlight, inFlight);
		try {
			await new Promise((resolve) => setTimeout(resolve, REQUEST_MS));
			const failure = failures.shift();
			if (failure) throw failure;
			return await server.syncMessages(params);
		} finally {
			inFlight--;
		}
	});

	const missingKeys = new Set<string>();
	const indexed = new Map<string, number>();
	const crawler = createSearchIndexCrawler({
		backend,
		syncMessages,
		decryptMessage: async (message) => {
			if (missingKeys.has(message.rid)) return message;
			indexed.set(message._id, new Date(message._updatedAt).getTime());
			return { ...message, e2e: 'done' } as IMessage;
		},
		writer: {
			remove: async (ids) => {
				ids.forEach((id) => indexed.delete(id));
			},
			flush: async () => undefined,
		},
		now: () => server.now(),
		pageSize: PAGE_SIZE,
		maxPending,
		...(roomKeys && { hasRoomKey: async (rid: string) => !missingKeys.has(rid) }),
	});

	const onError = jest.fn();
	const scheduler = createSearchIndexScheduler({
		crawler,
		backend,
		getRooms: () => rooms,
		...(!defaultPause && { pauseMs: PAUSE_MS }),
		...(!defaultBackoff && { backoffBaseMs: 1000, backoffMaxMs: 60_000 }),
		random,
		onError,
	});

	const roomsOf = () => requests.map(({ params }) => params.roomId);
	const gaps = () => requests.slice(1).map(({ at }, i) => at - requests[i].at);

	return {
		server,
		backend,
		crawler,
		removeRoom,
		failures,
		requests,
		syncMessages,
		missingKeys,
		indexed,
		onError,
		scheduler,
		roomsOf,
		gaps,
		maxInFlight: () => maxInFlight,
	};
};

const twoRooms: SearchIndexRoom[] = [
	{ rid: 'old', lastActivityAt: NOW - 10 * HOUR },
	{ rid: 'recent', lastActivityAt: NOW - HOUR },
];

describe('createSearchIndexScheduler', () => {
	beforeEach(() => {
		jest.useFakeTimers({ now: NOW });
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	describe('activity', () => {
		it('sends the first request at once and keeps indexing while the user is active', async () => {
			const { scheduler, requests } = await setup({ rooms: twoRooms });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			expect(requests).toHaveLength(1);

			await jest.advanceTimersByTimeAsync(PAUSE_MS + REQUEST_MS);
			expect(requests).toHaveLength(2);
			expect(scheduler.getProgress().status).toBe('indexing');

			scheduler.stop();
		});

		it('waits 12 seconds between two requests by default', async () => {
			const { scheduler, requests, gaps } = await setup({ rooms: twoRooms, defaultPause: true });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(3 * (REQUEST_MS + 12_000) - 1);
			scheduler.stop();

			expect(requests).toHaveLength(3);
			for (const gap of gaps()) expect(gap).toBe(REQUEST_MS + 12_000);
		});
	});

	describe('pacing', () => {
		it('sends one request at a time, with the pause between two requests', async () => {
			const { scheduler, requests, gaps, maxInFlight } = await setup({ rooms: twoRooms });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(20_000);
			scheduler.stop();

			expect(requests.length).toBeGreaterThan(3);
			expect(maxInFlight()).toBe(1);
			for (const gap of gaps()) expect(gap).toBeGreaterThanOrEqual(REQUEST_MS + PAUSE_MS);
		});

		it('backfills the most recently active room first', async () => {
			const rooms: SearchIndexRoom[] = [
				{ rid: 'a', lastActivityAt: NOW - 3 * HOUR },
				{ rid: 'b', lastActivityAt: NOW - HOUR },
				{ rid: 'c', lastActivityAt: NOW - 2 * HOUR },
			];
			const { scheduler, roomsOf } = await setup({ rooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(3 * (REQUEST_MS + PAUSE_MS));
			scheduler.stop();

			expect(roomsOf().slice(0, 3)).toEqual(['b', 'c', 'a']);
		});

		it('runs the catch-up of rooms that have a saved lastUpdate before any backfill page', async () => {
			const { scheduler, backend, requests } = await setup({ rooms: twoRooms });
			await backend.setRoomState('old', { lastUpdate: NOW - 50 * HOUR, backfillCursor: `${NOW - 50 * HOUR}`, backfillDone: false });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			scheduler.stop();

			expect(requests[0].params).toMatchObject({ roomId: 'old', type: 'UPDATED', next: `${NOW - 50 * HOUR}_` });
		});

		it('indexes every message of every room, and never sends a sync call without a cursor', async () => {
			const { scheduler, server, indexed, requests } = await setup({ rooms: twoRooms });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			scheduler.stop();

			expect(indexed).toEqual(new Map([...server.liveVersions('old'), ...server.liveVersions('recent')]));
			for (const { params } of requests) {
				expect(params).not.toHaveProperty('lastUpdate');
				expect(Boolean(params.next) !== Boolean(params.previous)).toBe(true);
			}
		});

		it('sends no request after stop', async () => {
			const { scheduler, requests } = await setup({ rooms: twoRooms });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			scheduler.stop();
			await jest.advanceTimersByTimeAsync(60_000);

			expect(requests).toHaveLength(1);
		});
	});

	describe('rooms that the user opened', () => {
		const threeRooms: SearchIndexRoom[] = [
			{ rid: 'a', lastActivityAt: NOW - 3 * HOUR },
			{ rid: 'b', lastActivityAt: NOW - HOUR },
			{ rid: 'c', lastActivityAt: NOW - 2 * HOUR },
		];

		it('gives an opened room 3 of every 4 backfill pages, and the other rooms the 4th page in turn', async () => {
			const { scheduler, roomsOf } = await setup({ rooms: threeRooms, messagesPerRoom: 100 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			scheduler.focusRoom('a');
			await jest.advanceTimersByTimeAsync(8 * (REQUEST_MS + PAUSE_MS));
			scheduler.stop();

			expect(roomsOf().slice(0, 9)).toEqual(['b', 'a', 'a', 'a', 'c', 'a', 'a', 'a', 'b']);
		});

		it('backfills an opened room with every page when no other room has backfill left', async () => {
			const { scheduler, backend, roomsOf } = await setup({ rooms: threeRooms.slice(0, 1), messagesPerRoom: 100 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			scheduler.focusRoom('a');
			await jest.advanceTimersByTimeAsync(5 * (REQUEST_MS + PAUSE_MS));
			scheduler.stop();

			expect(roomsOf().slice(0, 6)).toEqual(['a', 'a', 'a', 'a', 'a', 'a']);
			expect((await backend.getRoomState('a'))?.backfillDone).toBe(false);
		});

		it('backfills the room that the user opened last first', async () => {
			const { scheduler, roomsOf } = await setup({ rooms: threeRooms });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			scheduler.focusRoom('a');
			scheduler.focusRoom('c');
			await jest.advanceTimersByTimeAsync(2 * (REQUEST_MS + PAUSE_MS));
			scheduler.stop();

			expect(roomsOf().slice(0, 3)).toEqual(['b', 'c', 'c']);
		});

		it('runs the whole catch-up of a room that the user opens at once, and repays the skipped pauses after it', async () => {
			const { scheduler, backend, requests } = await setup({ rooms: twoRooms, messagesPerRoom: 100 });
			await backend.setRoomState('old', { lastUpdate: NOW - HOUR, backfillDone: true });
			const openRoom = () => {
				scheduler.requestCatchUp(['old']);
				scheduler.focusRoom('old');
			};

			scheduler.start();
			await jest.advanceTimersByTimeAsync(2 * REQUEST_MS + PAUSE_MS + 100);
			expect(requests).toHaveLength(2);

			openRoom();
			await jest.advanceTimersByTimeAsync(2 * REQUEST_MS + 10);
			expect(requests.slice(2).map(({ params }) => [params.roomId, params.type])).toEqual([
				['old', 'UPDATED'],
				['old', 'DELETED'],
			]);

			openRoom();
			await jest.advanceTimersByTimeAsync(3 * PAUSE_MS - 100);
			expect(requests).toHaveLength(4);
			await jest.advanceTimersByTimeAsync(200);
			expect(requests[4].params).toMatchObject({ roomId: 'old', type: 'UPDATED' });
			scheduler.stop();
		});
	});

	describe('back-off', () => {
		it('waits for Retry-After on a 429, then asks for the same page again', async () => {
			const { scheduler, requests, failures } = await setup({ rooms: twoRooms });
			failures.push(httpError(429, { 'Retry-After': '30' }));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS + 30_000 - 1);
			expect(requests).toHaveLength(1);

			await jest.advanceTimersByTimeAsync(1);
			expect(requests).toHaveLength(2);
			expect(requests[1].params).toEqual(requests[0].params);

			scheduler.stop();
		});

		it('honours a Retry-After given as an HTTP date', async () => {
			const { scheduler, requests, failures } = await setup({ rooms: twoRooms });
			failures.push(httpError(503, { 'Retry-After': new Date(NOW + REQUEST_MS + 20_000).toUTCString() }));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			await jest.advanceTimersByTimeAsync(19_000);
			expect(requests).toHaveLength(1);

			await jest.advanceTimersByTimeAsync(1000);
			expect(requests).toHaveLength(2);

			scheduler.stop();
		});

		it('honours the X-RateLimit-Reset time that the Rocket.Chat rate limiter sends instead of Retry-After', async () => {
			const { scheduler, requests, failures } = await setup({ rooms: twoRooms });
			failures.push(httpError(429, { 'X-RateLimit-Reset': `${NOW + REQUEST_MS + 40_000}` }));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS + 39_000);
			expect(requests).toHaveLength(1);

			await jest.advanceTimersByTimeAsync(1000);
			expect(requests).toHaveLength(2);

			scheduler.stop();
		});

		it('backs off exponentially with jitter on 5xx, and starts again from the base delay after a success', async () => {
			const { scheduler, failures, gaps } = await setup({ rooms: twoRooms, random: () => 0.25 });
			failures.push(httpError(500), httpError(502), httpError(503), undefined, httpError(500));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(20_000);
			scheduler.stop();

			// The delay is half the exponential step plus a random part of the other half: 0.625 of 1 s, 2 s, 4 s.
			expect(gaps().slice(0, 5)).toEqual([REQUEST_MS + 625, REQUEST_MS + 1250, REQUEST_MS + 2500, REQUEST_MS + PAUSE_MS, REQUEST_MS + 625]);
		});

		it('backs off from 10 seconds up to 10 minutes by default', async () => {
			const { scheduler, failures, gaps } = await setup({ rooms: twoRooms, random: () => 1, defaultBackoff: true });
			failures.push(...Array.from({ length: 8 }, () => httpError(500)));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(35 * 60_000);
			scheduler.stop();

			expect(gaps().slice(0, 8)).toEqual(
				[10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 600_000, 600_000].map((delay) => REQUEST_MS + delay),
			);
		});

		it('spreads the delay of two clients with the jitter', async () => {
			const low = await setup({ rooms: twoRooms, random: () => 0 });
			const high = await setup({ rooms: twoRooms, random: () => 0.999 });
			low.failures.push(httpError(500));
			high.failures.push(httpError(500));

			low.scheduler.start();
			high.scheduler.start();
			await jest.advanceTimersByTimeAsync(5000);
			low.scheduler.stop();
			high.scheduler.stop();

			expect(low.gaps()[0]).toBe(REQUEST_MS + 500);
			expect(high.gaps()[0]).toBeGreaterThan(REQUEST_MS + 990);
		});
	});

	describe('room access', () => {
		it('removes the room from the index on a 403 and sends no more requests for it', async () => {
			const { scheduler, failures, removeRoom, roomsOf, backend } = await setup({ rooms: twoRooms });
			await backend.upsert([{ id: 'x', rid: 'recent', uid: 'u2', username: 'bob', ts: NOW, updatedAt: NOW, kind: 'text', body: 'secret' }]);
			failures.push(httpError(403));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(30_000);
			scheduler.stop();

			expect(removeRoom).toHaveBeenCalledWith('recent');
			expect(await backend.search({ text: 'secret' })).toEqual([]);
			expect(roomsOf().filter((rid) => rid === 'recent')).toHaveLength(1);
			expect(roomsOf()).toContain('old');
		});

		it("removes the room on the server's not-allowed answer (400 error-not-allowed) for a room the user left", async () => {
			const { scheduler, failures, removeRoom } = await setup({ rooms: twoRooms });
			failures.push(httpError(400, {}, { success: false, error: 'Not allowed', errorType: 'error-not-allowed' }));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			scheduler.stop();

			expect(removeRoom).toHaveBeenCalledWith('recent');
		});

		it('removes a room that the user left after the page in flight, and sends no more requests for it', async () => {
			const { scheduler, removeRoom, roomsOf, backend } = await setup({ rooms: twoRooms });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS / 2);
			expect(roomsOf()).toEqual(['recent']);

			const removed = scheduler.removeRoom('recent');
			await jest.advanceTimersByTimeAsync(0);
			expect(removeRoom).not.toHaveBeenCalled();

			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			await removed;
			await jest.advanceTimersByTimeAsync(30_000);
			await scheduler.stop();

			expect(removeRoom).toHaveBeenCalledWith('recent');
			expect(await backend.getRoomState('recent')).toBeUndefined();
			expect(roomsOf().filter((rid) => rid === 'recent')).toHaveLength(1);
			expect(roomsOf()).toContain('old');
		});

		it('removes the rows of a removed room again on the next turn when the index rejected the removal', async () => {
			const { scheduler, backend, removeRoom, onError, roomsOf } = await setup({ rooms: twoRooms });
			await backend.upsert([{ id: 'x', rid: 'recent', uid: 'u2', username: 'bob', ts: NOW, updatedAt: NOW, kind: 'text', body: 'secret' }]);
			removeRoom.mockRejectedValueOnce(new Error('index busy'));

			scheduler.start();
			await scheduler.removeRoom('recent');
			expect(onError).toHaveBeenCalledWith(new Error('index busy'));
			await jest.advanceTimersByTimeAsync(30_000);
			await scheduler.stop();

			expect(removeRoom.mock.calls.filter(([rid]) => rid === 'recent')).toHaveLength(2);
			expect(await backend.search({ text: 'secret' })).toEqual([]);
			expect(roomsOf()).not.toContain('recent');
		});

		it('backs off and tries the room again after a 401 (an expired login), and skips no room', async () => {
			const { scheduler, failures, onError, roomsOf, gaps } = await setup({ rooms: twoRooms });
			failures.push(httpError(401), httpError(401));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(30_000);

			expect(roomsOf().slice(0, 3)).toEqual(['recent', 'recent', 'recent']);
			expect(gaps().slice(0, 2)).toEqual([REQUEST_MS + 750, REQUEST_MS + 1500]);
			expect(onError).not.toHaveBeenCalled();
			expect(scheduler.getProgress().roomsSkipped).toBe(0);
			await scheduler.stop();
		});

		it('backs off and tries the room again for as long as the server does not answer in time, and skips no room', async () => {
			const { scheduler, failures, onError, roomsOf } = await setup({ rooms: twoRooms });
			failures.push(...Array.from({ length: 5 }, () => httpError(408)));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(120_000);

			expect(roomsOf().slice(0, 6)).toEqual(Array(6).fill('recent'));
			expect(onError).not.toHaveBeenCalled();
			expect(scheduler.getProgress()).toMatchObject({ status: 'done', roomsSkipped: 0 });
			await scheduler.stop();
		});

		it('tries the room again when the body of a 400 does not arrive in time, and skips no room', async () => {
			const { scheduler, failures, onError, roomsOf } = await setup({ rooms: twoRooms });
			const stalled = {
				...httpError(400),
				clone: () => ({ json: () => Promise.reject(new DOMException('This operation was aborted', 'AbortError')) }),
			};
			failures.push(stalled);

			scheduler.start();
			await jest.advanceTimersByTimeAsync(30_000);

			expect(roomsOf().slice(0, 2)).toEqual(['recent', 'recent']);
			expect(onError).not.toHaveBeenCalled();
			expect(scheduler.getProgress().roomsSkipped).toBe(0);
			await scheduler.stop();
		});

		it('skips a room after three 400 answers whose body does not arrive in time, and goes on with the next room', async () => {
			const { scheduler, failures, roomsOf } = await setup({ rooms: twoRooms });
			const stalled = {
				...httpError(400),
				clone: () => ({ json: () => Promise.reject(new DOMException('This operation was aborted', 'AbortError')) }),
			};
			failures.push(...Array.from({ length: 5 }, () => stalled));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(30_000);

			expect(roomsOf().slice(0, 4)).toEqual(['recent', 'recent', 'recent', 'old']);
			await scheduler.stop();
		});

		it('indexes a room that was skipped while the client was offline once the connection is back', async () => {
			const { scheduler, failures, indexed } = await setup({ rooms: twoRooms, messagesPerRoom: 5 });
			failures.push(...Array.from({ length: 3 }, () => new TypeError('Failed to fetch')));
			const indexedOf = (rid: string) => [...indexed.keys()].filter((id) => id.startsWith(`${rid}-`)).length;

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			expect(scheduler.getProgress().roomsSkipped).toBe(1);
			expect(indexedOf('recent')).toBe(0);

			scheduler.requestCatchUpBetweenBackfill();
			await jest.advanceTimersByTimeAsync(60_000);

			expect(indexedOf('recent')).toBe(5);
			expect(scheduler.getProgress()).toMatchObject({ status: 'done', rooms: 2, roomsDone: 2, roomsSkipped: 0 });
			await scheduler.stop();
		});

		it('reads the edits made while the client was offline when the reconnect goes on with a catch-up that was reading the deletes', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, server, backend, failures, indexed } = await setup({ rooms, messagesPerRoom: 5 });
			await backend.setRoomState('recent', { lastUpdate: NOW - HOUR, backfillDone: true });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			// The updates are read: each request for the deletes fails.
			failures.push(...Array.from({ length: 3 }, () => new TypeError('Failed to fetch')));
			await jest.advanceTimersByTimeAsync(30_000);
			expect(scheduler.getProgress().roomsSkipped).toBe(1);
			server.edit('recent-m0');

			scheduler.requestCatchUpBetweenBackfill();
			await jest.advanceTimersByTimeAsync(30_000);

			expect(scheduler.isCaughtUp()).toBe(true);
			expect(indexed.get('recent-m0')).toBe(server.liveVersions('recent').get('recent-m0'));
			await scheduler.stop();
		});

		it('reports another error, skips that room and goes on with the next one', async () => {
			const { scheduler, failures, removeRoom, onError, roomsOf } = await setup({ rooms: twoRooms });
			const error = httpError(400, {}, { success: false, errorType: 'error-invalid-params' });
			failures.push(error);

			scheduler.start();
			expect(scheduler.getRoomBackfill('recent')).toBe('pending');
			await jest.advanceTimersByTimeAsync(30_000);
			expect(scheduler.getProgress()).toMatchObject({ status: 'done', roomsSkipped: 1 });
			expect(scheduler.getRoomBackfill('recent')).toBe('skipped');
			expect(scheduler.getRoomBackfill('old')).toBe('finished');
			scheduler.stop();

			expect(onError).toHaveBeenCalledWith(error);
			expect(removeRoom).not.toHaveBeenCalledWith('recent');
			expect(roomsOf().filter((rid) => rid === 'recent')).toHaveLength(1);
			expect(roomsOf().filter((rid) => rid === 'old').length).toBeGreaterThan(1);
		});
	});

	describe('full index', () => {
		it('stops the run at the first quota error, reports it once and skips no room', async () => {
			const { scheduler, failures, onError, requests } = await setup({ rooms: twoRooms });
			const full = new Error("Error invoking remote method 'e2ee-search': E2EESearchQuotaError: E2EE search index has more than 10 docs");
			failures.push(full);

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);

			expect(requests).toHaveLength(1);
			expect(onError).toHaveBeenCalledTimes(1);
			expect(onError).toHaveBeenCalledWith(full);
			expect(scheduler.getProgress()).toMatchObject({ status: 'stopped', roomsSkipped: 0 });
		});

		const quotaError = () => new Error('E2EESearchQuotaError: E2EE search index has more than 10 docs');

		it('starts the run again after a full index stopped it only when asked, not on room activity', async () => {
			const { scheduler, failures, requests } = await setup({ rooms: twoRooms });
			failures.push(quotaError());

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			scheduler.noteRoomActivity();
			scheduler.requestCatchUp(['recent']);
			await jest.advanceTimersByTimeAsync(60_000);
			expect(requests).toHaveLength(1);

			scheduler.resumeAfterFull();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			expect(requests).toHaveLength(2);
			expect(scheduler.getProgress().status).not.toBe('stopped');
			await scheduler.stop();
		});

		it('does not start a run that a stop ended after the index was full', async () => {
			const { scheduler, failures, requests } = await setup({ rooms: twoRooms });
			failures.push(quotaError());

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			await scheduler.stop();
			scheduler.resumeAfterFull();
			scheduler.noteRoomActivity();
			scheduler.requestCatchUp();
			await jest.advanceTimersByTimeAsync(60_000);

			expect(requests).toHaveLength(1);
			expect(scheduler.getProgress().status).toBe('stopped');
		});
	});

	describe('restart', () => {
		it('catches up a skipped room again when that room is asked for, and leaves the other skipped rooms', async () => {
			const { scheduler, server, backend, failures, indexed } = await setup({ rooms: twoRooms, messagesPerRoom: 5 });
			for (const { rid } of twoRooms) await backend.setRoomState(rid, { lastUpdate: NOW - 200 * HOUR, backfillDone: true });
			const invalid = httpError(400, {}, { success: false, errorType: 'error-invalid-params' });
			failures.push(invalid, invalid);
			scheduler.start();
			await jest.advanceTimersByTimeAsync(30_000);
			expect(scheduler.getSkippedRooms()).toEqual(['recent', 'old']);
			indexed.set('recent-m0', 0);

			server.remove('recent-m0');
			scheduler.requestCatchUpBetweenBackfill(['recent']);
			await jest.advanceTimersByTimeAsync(30_000);

			expect(indexed.has('recent-m0')).toBe(false);
			expect(scheduler.getSkippedRooms()).toEqual(['old']);
			await scheduler.stop();
		});

		it('tries a room that an error skipped again after a stop and a start', async () => {
			const { scheduler, failures, roomsOf } = await setup({ rooms: [{ rid: 'recent', lastActivityAt: NOW }] });
			failures.push(httpError(400, {}, { success: false, errorType: 'error-invalid-params' }));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(10_000);
			expect(roomsOf()).toEqual(['recent']);

			scheduler.stop();
			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			scheduler.stop();

			expect(roomsOf()).toEqual(['recent', 'recent']);
		});
	});

	describe('room keys', () => {
		it('indexes the pending messages of a room when its key arrives, with no server request', async () => {
			const { scheduler, missingKeys, indexed, requests, server } = await setup({
				rooms: [{ rid: 'recent', lastActivityAt: NOW }],
				messagesPerRoom: 5,
			});
			missingKeys.add('recent');

			scheduler.start();
			await jest.advanceTimersByTimeAsync(10_000);
			expect(indexed.size).toBe(0);
			expect(scheduler.getProgress().pendingDecrypt).toBe(5);
			const sent = requests.length;

			missingKeys.clear();
			scheduler.retryPendingDecrypt('recent');
			await jest.advanceTimersByTimeAsync(0);

			expect(indexed).toEqual(server.liveVersions('recent'));
			expect(scheduler.getProgress().pendingDecrypt).toBe(0);
			expect(requests).toHaveLength(sent);

			scheduler.stop();
		});

		it('counts a live message that failed to decrypt as pending, and indexes it when the key of its room arrives', async () => {
			const { scheduler, missingKeys, indexed } = await setup({
				rooms: [{ rid: 'recent', lastActivityAt: NOW }],
				messagesPerRoom: 0,
			});
			const live = {
				_id: 'live1',
				rid: 'recent',
				t: 'e2e',
				e2e: 'pending',
				msg: 'ciphertext',
				ts: new Date(NOW),
				_updatedAt: new Date(NOW),
			};

			// Before the first start the runtime can still be emptying an out-of-date index.
			missingKeys.add('recent');
			scheduler.addPendingDecrypt(live as unknown as IMessage);
			expect(scheduler.getProgress().pendingDecrypt).toBe(1);

			scheduler.start();
			await jest.advanceTimersByTimeAsync(10_000);
			scheduler.addPendingDecrypt(live as unknown as IMessage);
			expect(scheduler.getProgress().pendingDecrypt).toBe(1);

			missingKeys.clear();
			scheduler.retryPendingDecrypt('recent');
			await jest.advanceTimersByTimeAsync(0);

			expect(indexed.has('live1')).toBe(true);
			expect(scheduler.getProgress().pendingDecrypt).toBe(0);

			scheduler.stop();
			scheduler.addPendingDecrypt(live as unknown as IMessage);
			expect(scheduler.getProgress().pendingDecrypt).toBe(0);
		});
	});

	describe('room list changes', () => {
		const busyAndBig = (): SearchIndexRoom[] => [
			{ rid: 'busy', lastActivityAt: NOW - HOUR },
			{ rid: 'big', lastActivityAt: NOW - 2 * HOUR },
		];

		it('catches up a room with new activity between two backfill pages of another room', async () => {
			const rooms = busyAndBig();
			const { scheduler, server, backend, indexed, requests } = await setup({ rooms, messagesPerRoom: 100 });
			await backend.setRoomState('busy', { lastUpdate: NOW - HOUR, backfillDone: true });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(5 * (REQUEST_MS + PAUSE_MS));
			expect(scheduler.getProgress().roomsDone).toBe(1);
			const sent = requests.length;

			server.send('new1', 'busy');
			rooms[0] = { rid: 'busy', lastActivityAt: server.now() };
			scheduler.noteRoomActivity();
			await jest.advanceTimersByTimeAsync(3 * (REQUEST_MS + PAUSE_MS));

			expect(indexed.has('new1')).toBe(true);
			expect(requests.slice(sent).some(({ params }) => params.roomId === 'busy')).toBe(true);
			// The backfill of the big room is not done: the catch-up did not wait for it.
			expect(scheduler.getProgress().roomsDone).toBe(1);
			scheduler.stop();
		});

		it('keeps the backfill going while a busy room has new activity before every turn', async () => {
			const rooms = busyAndBig();
			const { scheduler, server, backend, requests } = await setup({ rooms, messagesPerRoom: 100 });
			await backend.setRoomState('busy', { lastUpdate: NOW - HOUR, backfillDone: true });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(3 * (REQUEST_MS + PAUSE_MS));
			const sent = requests.length;

			for (let i = 0; i < 8; i++) {
				server.send(`busy-new${i}`, 'busy');
				rooms[0] = { rid: 'busy', lastActivityAt: server.now() };
				scheduler.noteRoomActivity();
				await jest.advanceTimersByTimeAsync(REQUEST_MS + PAUSE_MS);
			}

			const turns = requests.slice(sent).map(({ params }) => params.roomId);
			expect(turns.filter((rid) => rid === 'busy').length).toBeGreaterThanOrEqual(3);
			expect(turns.filter((rid) => rid === 'big').length).toBeGreaterThanOrEqual(3);
			scheduler.stop();
		});

		it('ignores a change of the room list before start', async () => {
			const rooms = busyAndBig();
			const { scheduler, requests } = await setup({ rooms });

			scheduler.noteRoomActivity();
			await jest.advanceTimersByTimeAsync(10 * (REQUEST_MS + PAUSE_MS));

			expect(requests).toHaveLength(0);
		});

		it('catches up an idle room whose activity moved, after the refresh interval, with no reconnect', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, server, indexed, requests } = await setup({ rooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			expect(scheduler.getProgress().status).toBe('done');
			const sent = requests.length;

			server.send('new1', 'recent');
			rooms[0] = { rid: 'recent', lastActivityAt: server.now() };
			await jest.advanceTimersByTimeAsync(5 * 60_000 + 10_000);

			expect(requests.length).toBeGreaterThan(sent);
			expect(indexed.has('new1')).toBe(true);
			scheduler.stop();
		});

		it('sends no request on the refresh when no room changed', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, requests } = await setup({ rooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			const sent = requests.length;
			await jest.advanceTimersByTimeAsync(15 * 60_000);

			expect(requests).toHaveLength(sent);
			scheduler.stop();
		});

		it('indexes a room that the user joined while the scheduler was idle', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, server, indexed } = await setup({ rooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			for (let i = 0; i < 3; i++) server.addHistory(`joined-m${i}`, 'joined', NOW - (i + 1) * HOUR);
			rooms.push({ rid: 'joined', lastActivityAt: NOW - HOUR });
			await jest.advanceTimersByTimeAsync(5 * 60_000 + 10_000);

			expect(['joined-m0', 'joined-m1', 'joined-m2'].every((id) => indexed.has(id))).toBe(true);
			scheduler.stop();
		});

		it('indexes a room again when the user joined it again while its removal waited for the page in flight', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, indexed } = await setup({ rooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS / 2);
			const left = rooms.splice(0);
			const removed = scheduler.removeRoom('recent');
			rooms.push(...left);
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			await removed;
			indexed.clear();
			await jest.advanceTimersByTimeAsync(5 * 60_000 + 30_000);

			expect(indexed.size).toBe(5);
			scheduler.stop();
		});

		it('indexes a room again after the user left it and joined it again', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, indexed, roomsOf } = await setup({ rooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			const left = rooms.splice(0);
			await scheduler.removeRoom('recent');
			indexed.clear();
			await jest.advanceTimersByTimeAsync(5 * 60_000 + 10_000);
			const sentWhileLeft = roomsOf().length;

			rooms.push(...left);
			await jest.advanceTimersByTimeAsync(5 * 60_000 + 30_000);

			expect(roomsOf().length).toBeGreaterThan(sentWhileLeft);
			expect(indexed.size).toBe(5);
			scheduler.stop();
		});

		it('indexes a room again when the user left it and joined it again before the next refresh', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, indexed } = await setup({ rooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			const left = rooms.splice(0);
			await scheduler.removeRoom('recent');
			rooms.push(...left);
			indexed.clear();
			await jest.advanceTimersByTimeAsync(5 * 60_000 + 30_000);

			expect(indexed.size).toBe(5);
			scheduler.stop();
		});

		it('indexes a room again when it is chosen again while the removal that started when it was unchosen still runs', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, indexed } = await setup({ rooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			indexed.clear();
			await scheduler.removeRoom('recent', { absent: true });
			await jest.advanceTimersByTimeAsync(60_000);

			expect(indexed.size).toBe(5);
			scheduler.stop();
		});

		it.each([
			['chosen again', { absent: true }, false],
			['joined again', undefined, true],
		])('indexes every message of a room that is %s, also when the rooms are read during its removal', async (_case, options, leaves) => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, backend, removeRoom, indexed } = await setup({ rooms, messagesPerRoom: 5 });
			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			indexed.clear();
			const [room] = rooms;
			if (leaves) rooms.length = 0;
			removeRoom.mockImplementationOnce(async (rid) => {
				await new Promise((resolve) => setTimeout(resolve, 5000));
				await backend.removeRoom(rid);
			});

			const removed = scheduler.removeRoom('recent', options);
			await jest.advanceTimersByTimeAsync(1000);
			scheduler.noteRoomActivity();
			if (leaves) rooms.push(room);
			await jest.advanceTimersByTimeAsync(1000);
			scheduler.noteRoomActivity();
			await jest.advanceTimersByTimeAsync(60_000);
			await removed;

			expect(indexed.size).toBe(5);
			expect(await backend.getRoomState('recent')).toMatchObject({ backfillDone: true });
			await scheduler.stop();
		});

		it('only catches up a room that keeps its rows with encryption off: its deletes leave the index, and it gets no backfill', async () => {
			const rooms = [{ rid: 'plain', lastActivityAt: NOW, catchUpOnly: true as const }];
			const { scheduler, backend, server, indexed, requests } = await setup({ rooms, messagesPerRoom: 5 });
			await backend.setRoomState('plain', { lastUpdate: NOW - HOUR, backfillCursor: `${NOW - 98 * HOUR}`, backfillDone: false });
			indexed.set('plain-m4', NOW - 96 * HOUR);
			server.remove('plain-m4');

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);

			expect(indexed.has('plain-m4')).toBe(false);
			expect(requests.map(({ params }) => params.type)).toEqual(['UPDATED', 'DELETED']);
			expect(scheduler.getProgress()).toMatchObject({ rooms: 1, roomsDone: 1 });
			scheduler.stop();
		});

		it('keeps the rows of a room whose encryption was turned off before its first page, and removes the ones that were deleted', async () => {
			const rooms: SearchIndexRoom[] = [{ rid: 'plain', lastActivityAt: NOW, catchUpOnly: true }];
			const { scheduler, server, indexed, missingKeys, removeRoom, requests } = await setup({ rooms, messagesPerRoom: 5 });
			missingKeys.add('plain');
			for (const id of ['plain-m3', 'plain-m4']) indexed.set(id, NOW - 96 * HOUR);
			server.remove('plain-m4');

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			expect([...indexed.keys()]).toEqual(['plain-m3']);
			// The first read waits for the room key once.
			expect(requests.map(({ params }) => params.type)).toEqual(['UPDATED', 'UPDATED', 'DELETED']);

			delete rooms[0].catchUpOnly;
			missingKeys.clear();
			scheduler.retryPendingDecrypt('plain');
			await jest.advanceTimersByTimeAsync(60_000);
			expect([...indexed.keys()].sort()).toEqual(['plain-m0', 'plain-m1', 'plain-m2', 'plain-m3']);
			expect(removeRoom).not.toHaveBeenCalled();
			await scheduler.stop();
		});

		it('reads the deletes of a room whose encryption is turned off while the scheduler runs, before its first page', async () => {
			const rooms: SearchIndexRoom[] = [
				{ rid: 'other', lastActivityAt: NOW },
				{ rid: 'plain', lastActivityAt: NOW - HOUR },
			];
			const { scheduler, server, indexed, missingKeys, roomsOf } = await setup({ rooms, messagesPerRoom: 5 });
			missingKeys.add('plain');
			for (const id of ['plain-m3', 'plain-m4']) indexed.set(id, NOW - 96 * HOUR);

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			expect(roomsOf()).toEqual(['other']);
			rooms[1].catchUpOnly = true;
			server.remove('plain-m4');
			scheduler.requestCatchUpBetweenBackfill();
			await jest.advanceTimersByTimeAsync(120_000);

			expect([...indexed.keys()].filter((id) => id.startsWith('plain'))).toEqual(['plain-m3']);
			await scheduler.stop();
		});

		it('indexes the waiting messages of a room whose key arrives while the scheduler looks for its next job', async () => {
			const { scheduler, backend, crawler } = await setup({ rooms: twoRooms, messagesPerRoom: 0 });
			const retry = jest.spyOn(crawler, 'retryPendingDecrypt');
			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);

			let answer: () => void = () => undefined;
			const getRoomState = backend.getRoomState.bind(backend);
			jest.spyOn(backend, 'getRoomState').mockImplementationOnce(async (rid) => {
				await new Promise<void>((resolve) => {
					answer = resolve;
				});
				return { ...(await getRoomState(rid)), lastUpdate: undefined } as never;
			});
			scheduler.requestCatchUp(['old']);
			await jest.advanceTimersByTimeAsync(0);
			scheduler.retryPendingDecrypt('recent');
			answer();
			await jest.advanceTimersByTimeAsync(1_000);

			expect(retry).toHaveBeenCalledWith('recent');
			await scheduler.stop();
		});

		it('indexes a room that was chosen again only after its old rows are gone, also when a start comes between', async () => {
			const { scheduler, backend, removeRoom } = await setup({ rooms: twoRooms, messagesPerRoom: 5 });
			removeRoom.mockRejectedValueOnce(new Error('index full')).mockRejectedValueOnce(new Error('index full'));

			await scheduler.removeRoom('recent', { absent: true });
			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			await scheduler.stop();

			expect(await backend.getRoomState('recent')).toMatchObject({ backfillDone: true });
		});

		it('catches up only the requested room', async () => {
			const { scheduler, requests } = await setup({ rooms: twoRooms, messagesPerRoom: 5 });

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			const sent = requests.length;
			scheduler.requestCatchUp(['old']);
			await jest.advanceTimersByTimeAsync(10_000);

			expect(requests.slice(sent).map(({ params }) => params.roomId)).toEqual(['old', 'old']);
			scheduler.stop();
		});
	});

	describe('rooms without their key', () => {
		it('keeps the backfill checkpoint of a room whose key is missing while other rooms have work, and reads the page again when the key arrives', async () => {
			const { scheduler, missingKeys, indexed, backend, roomsOf } = await setup({ rooms: twoRooms, messagesPerRoom: 25 });
			missingKeys.add('recent');

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			expect(roomsOf()).toEqual(['recent']);
			expect(await backend.getRoomState('recent')).toBeUndefined();

			await jest.advanceTimersByTimeAsync(2 * (PAUSE_MS + REQUEST_MS));
			expect(roomsOf().slice(1)).toEqual(['old', 'old']);

			const sent = roomsOf().length;
			missingKeys.clear();
			scheduler.retryPendingDecrypt('recent');
			await jest.advanceTimersByTimeAsync(PAUSE_MS + REQUEST_MS);
			// The room reads its page again at once, before the last page of the other room.
			expect(roomsOf()[sent]).toBe('recent');

			await jest.advanceTimersByTimeAsync(60_000);
			expect(scheduler.getProgress()).toMatchObject({ status: 'done', roomsDone: 2, pendingDecrypt: 0 });
			expect(indexed.size).toBe(50);
			scheduler.stop();
		});

		it('indexes the pages of a room whose key never arrives once nothing else is left, so its older history is not blocked', async () => {
			const { scheduler, missingKeys, backend } = await setup({ rooms: [{ rid: 'recent', lastActivityAt: NOW }], messagesPerRoom: 25 });
			missingKeys.add('recent');

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);

			// The saved state stays before the pending messages, so a restart reads them again.
			expect(await backend.getRoomState('recent')).toMatchObject({ backfillDone: false });
			expect(scheduler.getProgress()).toMatchObject({ status: 'done', roomsDone: 1, pendingDecrypt: 25 });
			expect(scheduler.getRoomBackfill('recent')).toBe('finished');
			scheduler.stop();
		});

		it('reads a room again when the pending limit dropped some of its messages before its key arrived', async () => {
			const { scheduler, missingKeys, indexed, backend } = await setup({
				rooms: [{ rid: 'recent', lastActivityAt: NOW }],
				messagesPerRoom: 25,
				maxPending: 5,
				roomKeys: true,
			});
			missingKeys.add('recent');

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			expect(scheduler.getProgress()).toMatchObject({ status: 'done', roomsDone: 1, pendingDecrypt: 5 });

			missingKeys.clear();
			scheduler.retryPendingDecrypt('recent');
			await jest.advanceTimersByTimeAsync(60_000);

			expect(indexed.size).toBe(25);
			expect(await backend.getRoomState('recent')).toMatchObject({ backfillDone: true });
			expect(scheduler.getProgress()).toMatchObject({ status: 'done', roomsDone: 1, pendingDecrypt: 0 });
			scheduler.stop();
		});

		it('waits for the key again in a room that the user joined again after its wait ran out', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, missingKeys, backend, roomsOf } = await setup({ rooms, messagesPerRoom: 25 });
			missingKeys.add('recent');

			scheduler.start();
			await jest.advanceTimersByTimeAsync(60_000);
			expect(scheduler.getProgress()).toMatchObject({ status: 'done', roomsDone: 1 });

			const left = rooms.splice(0);
			await scheduler.removeRoom('recent');
			await jest.advanceTimersByTimeAsync(5 * 60_000 + 10_000);
			const sent = roomsOf().length;
			rooms.push(...left);
			scheduler.requestCatchUp();
			await jest.advanceTimersByTimeAsync(REQUEST_MS + 10);

			expect(roomsOf().slice(sent)).toEqual(['recent']);
			expect(await backend.getRoomState('recent')).toBeUndefined();
			scheduler.stop();
		});
	});

	describe('progress', () => {
		it('counts the rooms whose backfill is done and the indexed messages, and tells the subscribers', async () => {
			const { scheduler } = await setup({ rooms: twoRooms, messagesPerRoom: 15 });
			const listener = jest.fn();
			scheduler.subscribe(listener);

			expect(scheduler.getProgress()).toEqual({
				status: 'stopped',
				rooms: 2,
				roomsDone: 0,
				roomsSkipped: 0,
				indexed: 0,
				pendingDecrypt: 0,
			});

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);
			expect(scheduler.getProgress()).toMatchObject({ status: 'indexing', rooms: 2, roomsDone: 0, indexed: PAGE_SIZE });

			await jest.advanceTimersByTimeAsync(60_000);
			expect(scheduler.getProgress()).toEqual({ status: 'done', rooms: 2, roomsDone: 2, roomsSkipped: 0, indexed: 30, pendingDecrypt: 0 });
			expect(listener).toHaveBeenCalled();

			scheduler.stop();
			expect(scheduler.getProgress().status).toBe('stopped');
		});

		it('reports every room caught up after their catch-ups, while the history backfill still runs', async () => {
			const { scheduler, backend } = await setup({ rooms: twoRooms });
			for (const { rid } of twoRooms) await backend.setRoomState(rid, { lastUpdate: NOW - HOUR, backfillDone: false });

			scheduler.start();
			expect(scheduler.isCaughtUp()).toBe(false);

			// Each catch-up reads the updates, then the deletes: 2 requests per room.
			await jest.advanceTimersByTimeAsync(4 * (REQUEST_MS + PAUSE_MS) - PAUSE_MS);
			expect(scheduler.isCaughtUp()).toBe(true);
			expect(scheduler.getProgress()).toMatchObject({ status: 'indexing', roomsDone: 0 });

			await scheduler.stop();
		});

		it('takes turns between the catch-ups of a reconnect and the backfill pages, and is caught up after them', async () => {
			const { scheduler, backend, requests } = await setup({ rooms: twoRooms, messagesPerRoom: 100 });
			for (const { rid } of twoRooms) await backend.setRoomState(rid, { lastUpdate: NOW - HOUR, backfillDone: false });
			scheduler.start();
			await jest.advanceTimersByTimeAsync(4 * (REQUEST_MS + PAUSE_MS));
			expect(scheduler.isCaughtUp()).toBe(true);

			const sent = requests.length;
			scheduler.requestCatchUpBetweenBackfill();
			expect(scheduler.isCaughtUp()).toBe(false);
			await jest.advanceTimersByTimeAsync(4 * (REQUEST_MS + PAUSE_MS));

			// A backfill page reads older messages (`previous`), a catch-up newer ones (`next`).
			const backfillPages = requests.slice(sent).filter(({ params }) => params.previous);
			expect(backfillPages.length).toBeGreaterThan(0);
			await jest.advanceTimersByTimeAsync(10 * (REQUEST_MS + PAUSE_MS));
			expect(scheduler.isCaughtUp()).toBe(true);

			scheduler.stop();
		});

		it('catches up again only the room that is asked for, and is not caught up before that', async () => {
			const { scheduler, server, backend, requests, indexed } = await setup({ rooms: twoRooms, messagesPerRoom: 5 });
			for (const { rid } of twoRooms) await backend.setRoomState(rid, { lastUpdate: NOW - 200 * HOUR, backfillDone: true });
			scheduler.start();
			await jest.advanceTimersByTimeAsync(30_000);
			expect(scheduler.isCaughtUp()).toBe(true);
			expect(indexed.has('recent-m0')).toBe(true);

			const sent = requests.length;
			server.remove('recent-m0');
			scheduler.requestCatchUpBetweenBackfill(['recent']);
			expect(scheduler.isCaughtUp()).toBe(false);
			await jest.advanceTimersByTimeAsync(30_000);

			expect(scheduler.isCaughtUp()).toBe(true);
			expect(indexed.has('recent-m0')).toBe(false);
			expect(requests.slice(sent).map(({ params }) => params.roomId)).toEqual(['recent', 'recent']);
			await scheduler.stop();
		});

		it('names a room that is chosen again before the index removed its rows, until they are gone', async () => {
			const { scheduler, removeRoom } = await setup({ rooms: twoRooms });
			removeRoom.mockRejectedValueOnce(new Error('index busy'));

			await scheduler.removeRoom('recent', { absent: true });

			expect(scheduler.getUnremovedRooms()).toEqual(['recent']);
			expect(scheduler.getSkippedRooms()).toEqual(['recent']);

			scheduler.start();
			await jest.advanceTimersByTimeAsync(30_000);

			expect(scheduler.getUnremovedRooms()).toEqual([]);
			expect(scheduler.getSkippedRooms()).toEqual([]);
			await scheduler.stop();
		});

		it('is caught up when the other rooms are, after an error skipped the catch-up of a room, and names that room', async () => {
			const { scheduler, backend, failures } = await setup({ rooms: twoRooms });
			for (const { rid } of twoRooms) await backend.setRoomState(rid, { lastUpdate: NOW - HOUR, backfillDone: true });
			failures.push(httpError(400, {}, { success: false, errorType: 'error-invalid-params' }));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(10_000);

			expect(scheduler.getProgress().roomsSkipped).toBe(1);
			expect(scheduler.isCaughtUp()).toBe(true);
			expect(scheduler.getSkippedRooms()).toEqual(['recent']);
			await scheduler.stop();
		});

		it('is not caught up when a reconnect comes while the catch-up of an older reconnect reads its last page', async () => {
			const rooms = [{ rid: 'recent', lastActivityAt: NOW }];
			const { scheduler, backend, requests } = await setup({ rooms });
			await backend.setRoomState('recent', { lastUpdate: NOW - HOUR, backfillDone: true });
			scheduler.start();
			await jest.advanceTimersByTimeAsync(10_000);
			expect(scheduler.isCaughtUp()).toBe(true);

			const sent = requests.length;
			scheduler.requestCatchUpBetweenBackfill();
			// The catch-up reads the updates, then the deletes: the second reconnect comes while the deletes are read.
			while (requests.length < sent + 2) await jest.advanceTimersByTimeAsync(10);
			expect(requests.at(-1)?.params.type).toBe('DELETED');
			scheduler.requestCatchUpBetweenBackfill();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);

			expect(scheduler.isCaughtUp()).toBe(false);
			await jest.advanceTimersByTimeAsync(10_000);
			expect(scheduler.isCaughtUp()).toBe(true);
			expect(requests.length).toBe(sent + 4);
			await scheduler.stop();
		});

		it('shows the back-off while it waits after an error outside a request', async () => {
			const { scheduler, backend, onError } = await setup({ rooms: twoRooms });
			jest.spyOn(backend, 'getRoomState').mockRejectedValueOnce(new Error('index busy'));

			scheduler.start();
			await jest.advanceTimersByTimeAsync(0);

			expect(onError).toHaveBeenCalledWith(new Error('index busy'));
			expect(scheduler.getProgress().status).toBe('backing-off');

			await jest.advanceTimersByTimeAsync(60_000);
			expect(scheduler.getProgress().status).not.toBe('backing-off');
			await scheduler.stop();
		});

		it('resolves the stop with the room of the last request, after that request ended', async () => {
			const { scheduler } = await setup({ rooms: twoRooms });
			expect(await scheduler.stop()).toBeUndefined();

			scheduler.start();
			await jest.advanceTimersByTimeAsync(REQUEST_MS / 2);
			const stopping = scheduler.stop();
			await jest.advanceTimersByTimeAsync(REQUEST_MS);

			expect(await stopping).toBe('recent');
		});
	});
});

describe('createSearchIndexScheduler and the rate limit that devices at one address share', () => {
	beforeEach(() => {
		jest.useFakeTimers({ now: NOW });
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	/** Counts the calls of a fixed window, as the server's route limiter does, and answers with its headers. */
	const createLimiter = (limit: number, windowMs: number) => {
		let windowStart = Number.NEGATIVE_INFINITY;
		let used = 0;
		let lowest = limit;
		return {
			call(): SyncMessagesRateLimit {
				const at = Date.now();
				if (at >= windowStart + windowMs) {
					windowStart = at;
					used = 0;
				}
				used++;
				lowest = Math.min(lowest, limit - used);
				return { limit, remaining: Math.max(0, limit - used), resetAt: windowStart + windowMs };
			},
			lowestRemaining: () => lowest,
		};
	};

	/** A scheduler of one room whose every backfill page is one request, answered by `request`. */
	const setupStub = (
		request: () => SyncMessagesRateLimit | undefined,
		options: Partial<Parameters<typeof createSearchIndexScheduler>[0]> = {},
	) => {
		const requests: number[] = [];
		const scheduler = createSearchIndexScheduler({
			crawler: {
				backfillRoomPage: async () => {
					requests.push(Date.now());
					return { done: false, indexed: 0, rateLimit: request() };
				},
				catchUpRoomPage: async () => ({ done: true, indexed: 0, removed: 0 }),
				retryPendingDecrypt: async () => ({ indexed: 0 }),
				addPendingDecrypt: () => undefined,
				countPendingDecrypt: () => 0,
				isBackfillDone: (state) => state?.backfillDone === true,
				forgetRoom: () => undefined,
			},
			backend: { getRoomState: async () => undefined, setRoomState: async () => undefined, removeRoom: async () => undefined },
			getRooms: () => [{ rid: 'r1', lastActivityAt: NOW }],
			random: () => 0.5,
			...options,
		});
		return { scheduler, requests, gaps: () => requests.slice(1).map((at, i) => at - requests[i]) };
	};

	it('keeps the normal pause while more than half of the window is left', async () => {
		const { scheduler, gaps } = setupStub(() => ({ limit: 10, remaining: 6, resetAt: Date.now() + 50_000 }));

		scheduler.start();
		await jest.advanceTimersByTimeAsync(3 * DEFAULT_PAUSE_MS);
		await scheduler.stop();

		expect(gaps()).toEqual([DEFAULT_PAUSE_MS, DEFAULT_PAUSE_MS, DEFAULT_PAUSE_MS]);
	});

	it.each([
		['half of the window is left', 10, 5],
		['less than half is left', 10, 2],
		['half of an odd limit, rounded up, is left', 9, 5],
	])('waits for the reset of the window, with jitter, when %s', async (_case, limit, remaining) => {
		const { scheduler, gaps } = setupStub(() => ({ limit, remaining, resetAt: Date.now() + 40_000 }));

		scheduler.start();
		await jest.advanceTimersByTimeAsync(2 * 46_000);
		await scheduler.stop();

		// 40 s until the reset, and half of the pause as jitter (random 0.5).
		expect(gaps()).toEqual([40_000 + DEFAULT_PAUSE_MS / 2, 40_000 + DEFAULT_PAUSE_MS / 2]);
	});

	it('waits no longer than backoffMaxMs for a reset far away, and no shorter than the pause for one that passed', async () => {
		const resets = [Date.now() + 24 * 60 * 60_000, Date.now() - 60_000];
		const { scheduler, gaps } = setupStub(() => ({ limit: 10, remaining: 1, resetAt: resets.shift() ?? Number.NaN }), {
			backoffMaxMs: 60_000,
		});

		scheduler.start();
		await jest.advanceTimersByTimeAsync(60_000 + DEFAULT_PAUSE_MS);
		await scheduler.stop();

		expect(gaps()).toEqual([60_000, DEFAULT_PAUSE_MS]);
	});

	it('ends the wait for a reset at stop', async () => {
		const { scheduler, requests } = setupStub(() => ({ limit: 10, remaining: 0, resetAt: Date.now() + 50_000 }));

		scheduler.start();
		await jest.advanceTimersByTimeAsync(1);
		const stopped = scheduler.stop();
		await jest.advanceTimersByTimeAsync(0);

		await expect(stopped).resolves.toBe('r1');
		await jest.advanceTimersByTimeAsync(120_000);
		expect(requests).toHaveLength(1);
	});

	it('leaves at least half of a shared window of 10 calls per 60 s, less the one call that the other device can send at the same time', async () => {
		const limiter = createLimiter(10, 60_000);
		const first = setupStub(() => limiter.call(), { random: () => 0.2 });
		const second = setupStub(() => limiter.call(), { random: () => 0.7 });

		first.scheduler.start();
		await jest.advanceTimersByTimeAsync(5_000);
		second.scheduler.start();
		await jest.advanceTimersByTimeAsync(30 * 60_000);
		await Promise.all([first.scheduler.stop(), second.scheduler.stop()]);

		expect(first.requests.length + second.requests.length).toBeGreaterThan(100);
		// Each device stops at half of the window. The other device sees the same window only after its own next request.
		expect(limiter.lowestRemaining()).toBeGreaterThanOrEqual(4);
	});

	it('clamps a Retry-After of one day to backoffMaxMs', async () => {
		let failed = false;
		const { scheduler, gaps } = setupStub(() => {
			if (failed) return undefined;
			failed = true;
			throw httpError(429, { 'Retry-After': String(24 * 60 * 60) });
		});

		scheduler.start();
		await jest.advanceTimersByTimeAsync(10 * 60_000 + 1);
		await scheduler.stop();

		expect(gaps()).toEqual([10 * 60_000]);
	});

	it('keeps the fixed pause when the server sends no rate-limit headers', async () => {
		const { scheduler, gaps } = setupStub(() => undefined);

		scheduler.start();
		await jest.advanceTimersByTimeAsync(3 * DEFAULT_PAUSE_MS);
		await scheduler.stop();

		expect(gaps()).toEqual([DEFAULT_PAUSE_MS, DEFAULT_PAUSE_MS, DEFAULT_PAUSE_MS]);
	});
});
