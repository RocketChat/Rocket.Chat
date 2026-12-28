import type { IMessage } from '@rocket.chat/core-typings';
import type { E2EESearchIndexEvent, ISearchIndexBackend } from '@rocket.chat/desktop-api';

import { createFakeSearchIndexBackend } from '../../../tests/mocks/client/fakeSearchIndexBackend';
import { createSyncMessagesServerMock } from '../../../tests/mocks/client/syncMessagesServerMock';
import { createSearchIndexDeleteStreams } from './searchIndexDeleteStreams';
import {
	backfillMonthsToMaxAgeMs,
	createSearchIndexRuntime,
	createSyncMessagesFetcher,
	REINDEX_AFTER_MS,
	SYNC_MESSAGES_TIMEOUT_MS,
	searchIndexTuningFromPreferences,
	toSearchIndexRooms,
} from './searchIndexRuntime';
import type { SearchIndexTuning } from './searchIndexRuntime';
import type { SearchIndexScheduler } from './searchIndexScheduler';

const NOW = Date.parse('2026-10-26T12:00:00Z');
const YEAR = 365 * 24 * 60 * 60 * 1000;

const createSessionStub = (initial?: ISearchIndexBackend) => {
	let active = initial;
	const listeners = new Set<() => void>();
	return {
		getActiveBackend: () => active,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		set(next: ISearchIndexBackend | undefined) {
			active = next;
			listeners.forEach((listener) => listener());
		},
	};
};

const createSchedulerStub = (): jest.Mocked<SearchIndexScheduler> => ({
	start: jest.fn(),
	stop: jest.fn(),
	requestCatchUp: jest.fn(),
	requestCatchUpBetweenBackfill: jest.fn(),
	noteRoomActivity: jest.fn(),
	resumeAfterFull: jest.fn(),
	focusRoom: jest.fn(),
	retryPendingDecrypt: jest.fn(),
	addPendingDecrypt: jest.fn(),
	removeRoom: jest.fn(),
	getProgress: jest.fn(),
	getRoomBackfill: jest.fn(),
	isCaughtUp: jest.fn(() => false),
	getSkippedRooms: jest.fn(() => []),
	getUnremovedRooms: jest.fn(() => []),
	subscribe: jest.fn((_listener: () => void) => jest.fn()),
});

/** A backend that sends index events, like the desktop app's. */
const withIndexEvents = <T extends ISearchIndexBackend>(backend: T) => {
	const listeners = new Set<(event: E2EESearchIndexEvent) => void>();
	return {
		backend: {
			...backend,
			onIndexEvent: (listener: (event: E2EESearchIndexEvent) => void) => {
				listeners.add(listener);
				return () => {
					listeners.delete(listener);
				};
			},
		},
		emit: (event: E2EESearchIndexEvent) => listeners.forEach((listener) => listener(event)),
		listenerCount: () => listeners.size,
	};
};

const stubRuntime = (initial?: ISearchIndexBackend, options: Partial<Parameters<typeof createSearchIndexRuntime>[0]> = {}) => {
	const session = createSessionStub(initial);
	const schedulers: { backend: ISearchIndexBackend; scheduler: jest.Mocked<SearchIndexScheduler> }[] = [];
	const runtime = createSearchIndexRuntime({
		session,
		writer: { remove: async () => undefined, flush: async () => undefined },
		syncMessages: jest.fn(),
		decryptMessage: async (message) => message,
		getRooms: () => [],
		createScheduler: (backend) => {
			const scheduler = createSchedulerStub();
			schedulers.push({ backend, scheduler });
			return scheduler;
		},
		...options,
	});
	return { session, schedulers, runtime };
};

const backendA = { name: 'A' } as unknown as ISearchIndexBackend;
const backendB = { name: 'B' } as unknown as ISearchIndexBackend;

describe('createSearchIndexRuntime', () => {
	it('starts a scheduler for the index that the session opens', () => {
		const { session, schedulers } = stubRuntime();
		expect(schedulers).toHaveLength(0);

		session.set(backendA);

		expect(schedulers).toHaveLength(1);
		expect(schedulers[0].backend).toBe(backendA);
		expect(schedulers[0].scheduler.start).toHaveBeenCalledTimes(1);
	});

	it('stops the scheduler when the session closes the index (logout)', () => {
		const { session, schedulers, runtime } = stubRuntime(backendA);

		session.set(undefined);

		expect(schedulers[0].scheduler.stop).toHaveBeenCalledTimes(1);
		expect(runtime.getScheduler()).toBeUndefined();
	});

	it('gives a new login a new scheduler and stops the old one', () => {
		const { session, schedulers } = stubRuntime(backendA);

		session.set(backendB);

		expect(schedulers).toHaveLength(2);
		expect(schedulers[0].scheduler.stop).toHaveBeenCalledTimes(1);
		expect(schedulers[1].backend).toBe(backendB);
		expect(schedulers[1].scheduler.start).toHaveBeenCalledTimes(1);
	});

	it('reports the indexing progress of the open index, and tells the subscribers when it changes', async () => {
		const { session, schedulers, runtime } = stubRuntime();
		const listener = jest.fn();
		runtime.subscribe(listener);
		expect(runtime.getProgress()).toBeUndefined();

		session.set(backendA);
		const { scheduler } = schedulers[0];
		const progress = { status: 'indexing', rooms: 40, roomsDone: 12, roomsSkipped: 0, indexed: 300, pendingDecrypt: 0 } as const;
		scheduler.getProgress.mockReturnValue(progress);
		const [[onSchedulerChange]] = scheduler.subscribe.mock.calls;
		listener.mockClear();
		onSchedulerChange();

		expect(listener).toHaveBeenCalledTimes(1);
		expect(runtime.getProgress()).toBe(progress);

		listener.mockClear();
		session.set(undefined);

		expect(listener).toHaveBeenCalled();
		expect(runtime.getProgress()).toBeUndefined();
		expect(scheduler.subscribe.mock.results[0].value).toHaveBeenCalledTimes(1);
	});

	it('catches up every room after a reconnect, and retries pending messages when a room key arrives', () => {
		const { schedulers, runtime } = stubRuntime(backendA);

		runtime.onReconnect();
		runtime.onRoomKeyReady('r1');

		expect(schedulers[0].scheduler.requestCatchUpBetweenBackfill).toHaveBeenCalledTimes(1);
		expect(schedulers[0].scheduler.retryPendingDecrypt).toHaveBeenCalledWith('r1');
	});

	it('removes a room through the new scheduler after a restart, once the old one ended its request in flight', async () => {
		const { schedulers, runtime } = stubRuntime(backendA);
		await runtime.whenSettled();
		let endRequest: (room: string | undefined) => void = () => undefined;
		schedulers[0].scheduler.stop.mockReturnValue(
			new Promise((resolve) => {
				endRequest = resolve;
			}),
		);

		runtime.restartScheduler();
		const removed = runtime.onRoomRemoved('r1');
		await Promise.resolve();
		expect(schedulers[0].scheduler.removeRoom).not.toHaveBeenCalled();

		endRequest('r1');
		await removed;

		expect(schedulers).toHaveLength(2);
		expect(schedulers[1].scheduler.removeRoom).toHaveBeenCalledWith('r1', { absent: true });
	});

	it('tells the scheduler that a room was absent when its removal started, also when it is listed again before the removal runs', async () => {
		const session = createSessionStub(backendA);
		const scheduler = createSchedulerStub();
		const rooms: { rid: string; lastActivityAt: number }[] = [];
		let endFlush: () => void = () => undefined;
		const runtime = createSearchIndexRuntime({
			session,
			writer: {
				remove: async () => undefined,
				flush: () =>
					new Promise<void>((resolve) => {
						endFlush = resolve;
					}),
			},
			syncMessages: jest.fn(),
			decryptMessage: async (message) => message,
			getRooms: () => rooms,
			createScheduler: () => scheduler,
		});

		const removed = runtime.onRoomRemoved('r1');
		rooms.push({ rid: 'r1', lastActivityAt: NOW });
		endFlush();
		await removed;

		expect(scheduler.removeRoom).toHaveBeenCalledWith('r1', { absent: true });
	});

	it('keeps the rows of a left room that the user joined again while the index listed its rooms', async () => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: 'u1' });
		await backend.setRoomState('rejoined', { backfillDone: true });
		await backend.setRoomState('left', { backfillDone: true });
		const subscribed = new Set<string>();
		const listRooms = backend.listRooms.bind(backend);
		jest.spyOn(backend, 'listRooms').mockImplementation(async () => {
			const rids = await listRooms();
			subscribed.add('rejoined');
			return rids;
		});
		const schedulers: jest.Mocked<SearchIndexScheduler>[] = [];
		const runtime = createSearchIndexRuntime({
			session: createSessionStub(backend),
			writer: { remove: async () => undefined, flush: async () => undefined },
			syncMessages: jest.fn(),
			decryptMessage: async (message) => message,
			getRooms: () => [],
			getSubscribedRids: () => new Set(subscribed),
			createScheduler: () => {
				schedulers.push(createSchedulerStub());
				return schedulers[0];
			},
		});

		await runtime.whenSettled();

		expect(schedulers[0].removeRoom.mock.calls).toEqual([['left']]);
	});

	it('passes a change of the room list to the scheduler of the open index, and does nothing with no index open', () => {
		const { session, schedulers, runtime } = stubRuntime();

		runtime.onRoomsChanged();
		session.set(backendA);
		runtime.onRoomsChanged();

		expect(schedulers[0].scheduler.noteRoomActivity).toHaveBeenCalledTimes(1);
	});

	it('catches up a room when it opens with no live stream, and again only after its stream closed', () => {
		const { session, schedulers, runtime } = stubRuntime();

		runtime.onRoomOpened('r0');
		session.set(backendA);
		const { requestCatchUp } = schedulers[0].scheduler;

		runtime.onRoomOpened('r1');
		runtime.onRoomOpened('r1');
		runtime.onRoomOpened('r0');
		expect(requestCatchUp.mock.calls).toEqual([[['r1']]]);

		runtime.onRoomClosed('r1');
		runtime.onRoomOpened('r1');
		expect(requestCatchUp.mock.calls).toEqual([[['r1']], [['r1']]]);
	});

	it('moves the backfill of a room forward on each open and on each search in it', () => {
		const { schedulers, runtime } = stubRuntime(backendA);
		const { focusRoom } = schedulers[0].scheduler;

		runtime.onRoomOpened('r1');
		runtime.onRoomOpened('r1');
		runtime.requestRoomCatchUp('r2');

		expect(focusRoom.mock.calls).toEqual([['r1'], ['r1'], ['r2']]);
	});

	it('keeps a live message that failed to decrypt for the retry of its room', () => {
		const { schedulers, runtime } = stubRuntime(backendA);
		const message = { _id: 'm1', rid: 'r1', t: 'e2e', e2e: 'pending', msg: 'ciphertext' } as IMessage;

		runtime.onDecryptFailed(message);

		expect(schedulers[0].scheduler.addPendingDecrypt).toHaveBeenCalledWith(message);
	});

	it('starts a new scheduler on the same index after the desktop app lost its rows, and empties the room of the last request', async () => {
		const removeRoom = jest.fn(async (_rid: string) => undefined);
		const { backend, emit, listenerCount } = withIndexEvents({ name: 'A', removeRoom } as unknown as ISearchIndexBackend);
		const { session, schedulers, runtime } = stubRuntime(backend);
		schedulers[0].scheduler.stop.mockResolvedValue('r1');

		emit({ type: 'changed' });
		await runtime.whenSettled();
		expect(schedulers).toHaveLength(1);

		emit({ type: 'lost' });
		await runtime.whenSettled();

		expect(schedulers[0].scheduler.stop).toHaveBeenCalledTimes(1);
		expect(removeRoom).toHaveBeenCalledWith('r1');
		expect(schedulers).toHaveLength(2);
		expect(schedulers[1].backend).toBe(backend);
		expect(schedulers[1].scheduler.start).toHaveBeenCalledTimes(1);
		expect(runtime.getScheduler()).toBe(schedulers[1].scheduler);

		session.set(undefined);
		expect(listenerCount()).toBe(0);
	});

	it('forgets the old time of the room that it empties after a loss, so the next reconnect does not empty the room again', async () => {
		const removeRoom = jest.fn(async (_rid: string) => undefined);
		const { backend, emit } = withIndexEvents({ name: 'A', removeRoom } as unknown as ISearchIndexBackend);
		let savedRooms: Record<string, number> = { r1: NOW - 1000, r2: NOW - 1000 };
		const { schedulers, runtime } = stubRuntime(backend, {
			now: () => NOW,
			syncTime: {
				read: () => NOW,
				write: () => undefined,
				readRooms: () => ({ ...savedRooms }),
				writeRooms: (rooms) => {
					savedRooms = rooms;
					return true;
				},
			},
		});
		await runtime.whenSettled();
		schedulers[0].scheduler.stop.mockResolvedValue('r1');

		emit({ type: 'lost' });
		await runtime.whenSettled();

		expect(removeRoom).toHaveBeenCalledWith('r1');
		expect(savedRooms).toEqual({ r2: NOW - 1000 });
	});

	it('empties the room of the last request again before the new scheduler starts, when the first try after the loss failed', async () => {
		jest.useFakeTimers();
		try {
			const removeRoom = jest.fn(async (_rid: string) => undefined).mockRejectedValueOnce(new Error('index busy'));
			const { backend, emit } = withIndexEvents({ name: 'A', removeRoom } as unknown as ISearchIndexBackend);
			const { schedulers, runtime } = stubRuntime(backend);
			schedulers[0].scheduler.stop.mockResolvedValue('r1');

			emit({ type: 'lost' });
			await jest.advanceTimersByTimeAsync(0);
			expect(removeRoom).toHaveBeenCalledTimes(1);
			expect(schedulers).toHaveLength(1);

			await jest.advanceTimersByTimeAsync(60_000);
			await runtime.whenSettled();

			expect(removeRoom.mock.calls).toEqual([['r1'], ['r1']]);
			expect(schedulers).toHaveLength(2);
			expect(schedulers[1].scheduler.start).toHaveBeenCalledTimes(1);
		} finally {
			jest.useRealTimers();
		}
	});

	it('removes a room of a newly opened index at once, while the index that closed still waits to recover from a loss', async () => {
		jest.useFakeTimers();
		try {
			const removeRoom = jest.fn(async (_rid: string) => undefined).mockRejectedValue(new Error('index busy'));
			const { backend, emit } = withIndexEvents({ name: 'A', removeRoom } as unknown as ISearchIndexBackend);
			const { session, schedulers, runtime } = stubRuntime(backend);
			schedulers[0].scheduler.stop.mockResolvedValue('r1');
			emit({ type: 'lost' });
			await jest.advanceTimersByTimeAsync(0);
			expect(removeRoom).toHaveBeenCalledTimes(1);

			session.set(backendB);
			void runtime.onRoomRemoved('r2');
			await jest.advanceTimersByTimeAsync(0);

			expect(schedulers[1].backend).toBe(backendB);
			expect(schedulers[1].scheduler.removeRoom).toHaveBeenCalledWith('r2', { absent: true });
		} finally {
			jest.useRealTimers();
		}
	});

	it('restarts the crawler of the open index with the current tuning, and keeps every row', async () => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: 'u1' });
		await backend.upsert([{ id: 'm1', rid: 'r1', uid: 'u2', username: 'bob', ts: NOW, updatedAt: NOW, kind: 'text', body: 'kept' }]);
		const session = createSessionStub(backend);
		const getTuning = jest.fn((): SearchIndexTuning => ({ pauseMs: 12_000 }));
		const runtime = createSearchIndexRuntime({
			session,
			writer: { remove: async () => undefined, flush: async () => undefined },
			syncMessages: jest.fn(),
			decryptMessage: async (message) => message,
			getRooms: () => [],
			getTuning,
		});
		const before = runtime.getScheduler();
		getTuning.mockReturnValue({ pauseMs: 30_000 });

		runtime.restartScheduler();
		await runtime.whenSettled();

		expect(getTuning.mock.results.map(({ value }) => value.pauseMs)).toEqual([12_000, 30_000]);
		expect(runtime.getScheduler()).toBeDefined();
		expect(runtime.getScheduler()).not.toBe(before);
		expect(await backend.listRooms()).toEqual(['r1']);
		expect((await backend.stats()).docs).toBe(1);
		runtime.dispose();
	});

	it('builds the crawler again at its start when the tuning changed while the open index was emptied', async () => {
		let releaseRooms!: (rids: string[]) => void;
		const backend = {
			name: 'A',
			listRooms: () =>
				new Promise<string[]>((resolve) => {
					releaseRooms = resolve;
				}),
		} as unknown as ISearchIndexBackend;
		const session = createSessionStub(backend);
		let pauseMs = 12_000;
		const built: { pauseMs: number; scheduler: jest.Mocked<SearchIndexScheduler> }[] = [];
		const runtime = createSearchIndexRuntime({
			session,
			writer: { remove: async () => undefined, flush: async () => undefined },
			syncMessages: jest.fn(),
			decryptMessage: async (message) => message,
			getRooms: () => [],
			syncTime: { read: () => undefined, write: jest.fn(), readRooms: () => ({}), writeRooms: () => true },
			createScheduler: () => {
				const scheduler = createSchedulerStub();
				built.push({ pauseMs, scheduler });
				return scheduler;
			},
		});

		pauseMs = 30_000;
		runtime.restartScheduler();
		expect(built).toHaveLength(1);
		releaseRooms([]);
		await runtime.whenSettled();

		expect(built.map((entry) => entry.pauseMs)).toEqual([12_000, 30_000]);
		expect(built[0].scheduler.start).not.toHaveBeenCalled();
		expect(built[1].scheduler.start).toHaveBeenCalledTimes(1);
		expect(runtime.getScheduler()).toBe(built[1].scheduler);
	});

	it('fills the index again after the desktop app cleared it, also when a page landed after the clear', async () => {
		jest.useFakeTimers({ now: NOW });
		try {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			for (let i = 0; i < 35; i++) server.addHistory(`m${i}`, 'r1', NOW - 1000 * (i + 1));

			const fake = createFakeSearchIndexBackend();
			await fake.open({ userId: 'u1' });
			const { backend, emit } = withIndexEvents(fake);
			const session = createSessionStub();
			const queued: IMessage[] = [];
			let requests = 0;
			let release: (() => void) | undefined;

			const runtime = createSearchIndexRuntime({
				session,
				writer: {
					remove: async () => undefined,
					flush: async () => {
						await backend.upsert(
							queued.splice(0).map((message) => ({
								id: message._id,
								rid: message.rid,
								uid: message.u._id,
								username: message.u.username,
								ts: new Date(message.ts).getTime(),
								updatedAt: new Date(message._updatedAt).getTime(),
								kind: 'text' as const,
								body: `plain ${message._id}`,
							})),
						);
					},
				},
				syncMessages: async (params) => {
					requests++;
					// The third backfill page is in flight when the user clears the index.
					if (requests === 3) {
						await new Promise<void>((resolve) => {
							release = resolve;
						});
					}
					return server.syncMessages(params);
				},
				decryptMessage: async (message) => {
					const decrypted = { ...message, e2e: 'done' } as IMessage;
					queued.push(decrypted);
					return decrypted;
				},
				getRooms: () => [{ rid: 'r1', lastActivityAt: NOW }],
				getTuning: () => ({ pauseMs: 1000, pageSize: 10 }),
			});

			session.set(backend);
			await jest.advanceTimersByTimeAsync(5000);
			expect(release).toBeDefined();

			// The desktop app empties the open index, the page in flight saves its position after that, then the event arrives.
			for (const rid of await backend.listRooms()) await backend.removeRoom(rid);
			release?.();
			await jest.advanceTimersByTimeAsync(0);
			expect((await backend.stats()).docs).toBe(10);
			emit({ type: 'lost' });
			await runtime.whenSettled();
			await jest.advanceTimersByTimeAsync(5 * 60_000);

			expect((await backend.stats()).docs).toBe(35);
			expect(await backend.getRoomState('r1')).toMatchObject({ backfillDone: true });
			runtime.dispose();
		} finally {
			jest.useRealTimers();
		}
	});

	it('backfills a one-year-old message into the index with the real crawler and scheduler', async () => {
		jest.useFakeTimers({ now: NOW });
		try {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			server.addHistory('old', 'r1', NOW - YEAR);
			for (let i = 0; i < 5; i++) server.addHistory(`m${i}`, 'r1', NOW - 1000 * (i + 1));

			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u1' });
			const session = createSessionStub();
			const queued: IMessage[] = [];

			const runtime = createSearchIndexRuntime({
				session,
				writer: {
					remove: async () => undefined,
					flush: async () => {
						await backend.upsert(
							queued.splice(0).map((message) => ({
								id: message._id,
								rid: message.rid,
								uid: message.u._id,
								username: message.u.username,
								ts: new Date(message.ts).getTime(),
								updatedAt: new Date(message._updatedAt).getTime(),
								kind: 'text' as const,
								body: `plain ${message._id}`,
							})),
						);
					},
				},
				syncMessages: (params) => server.syncMessages(params),
				decryptMessage: async (message) => {
					const decrypted = { ...message, e2e: 'done' } as IMessage;
					queued.push(decrypted);
					return decrypted;
				},
				getRooms: () => [{ rid: 'r1', lastActivityAt: NOW }],
			});

			session.set(backend);
			await jest.advanceTimersByTimeAsync(5 * 60_000);

			expect(await backend.getRoomState('r1')).toMatchObject({ backfillDone: true });
			expect((await backend.search({ text: 'plain old' })).map((hit) => hit.id)).toContain('old');
			runtime.dispose();
		} finally {
			jest.useRealTimers();
		}
	});
});

describe('createSearchIndexRuntime after the server dropped old deletion records', () => {
	const DAY = 24 * 60 * 60 * 1000;

	const setup = async (
		syncedAt: number | undefined,
		{
			failRemove = false,
			skippedRooms = {},
			deletesAreLive = () => true,
			onCatchUpStart,
		}: {
			failRemove?: boolean;
			skippedRooms?: Record<string, number>;
			deletesAreLive?: () => boolean;
			onCatchUpStart?: () => void;
		} = {},
	) => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: 'u1' });
		await backend.upsert([
			{ id: 'm1', rid: 'r1', uid: 'u2', username: 'bob', ts: NOW - DAY, updatedAt: NOW - DAY, kind: 'text', body: 'deleted long ago' },
		]);
		await backend.setRoomState('r1', { lastUpdate: NOW - 40 * DAY, backfillDone: true });
		if (failRemove) jest.spyOn(backend, 'removeRoom').mockRejectedValue(new Error('disk full'));

		const saved: number[] = [];
		let clock = NOW;
		let savedRooms = skippedRooms;
		const syncTime = {
			read: () => saved.at(-1) ?? syncedAt,
			write: (at: number) => saved.push(at),
			readRooms: () => savedRooms,
			writeRooms: (rooms: Record<string, number>) => {
				savedRooms = rooms;
				return true;
			},
		};
		const session = createSessionStub();
		const schedulers: jest.Mocked<SearchIndexScheduler>[] = [];
		const onError = jest.fn();
		const runtime = createSearchIndexRuntime({
			session,
			writer: { remove: async () => undefined, flush: async () => undefined },
			syncMessages: jest.fn(),
			decryptMessage: async (message) => message,
			getRooms: () => [{ rid: 'r1', lastActivityAt: NOW - DAY }],
			syncTime,
			deletesAreLive,
			onCatchUpStart,
			now: () => clock,
			onError,
			createScheduler: () => {
				const scheduler = createSchedulerStub();
				scheduler.getProgress.mockReturnValue({
					status: 'indexing',
					rooms: 1,
					roomsDone: 0,
					roomsSkipped: 0,
					indexed: 0,
					pendingDecrypt: 0,
				});
				schedulers.push(scheduler);
				return scheduler;
			},
		});
		const roomsAtStart: string[][] = [];
		session.set(backend);
		schedulers[0].start.mockImplementation(() => {
			void backend.listRooms().then((rids) => roomsAtStart.push(rids));
		});
		await runtime.whenSettled();

		const report = ({
			status = 'done',
			skipped = [],
			caughtUp = true,
		}: { status?: 'indexing' | 'done'; skipped?: string[]; caughtUp?: boolean } = {}) => {
			schedulers[0].isCaughtUp.mockReturnValue(caughtUp);
			schedulers[0].getSkippedRooms.mockReturnValue(skipped);
			schedulers[0].getProgress.mockReturnValue({
				status,
				rooms: 1,
				roomsDone: 1 - skipped.length,
				roomsSkipped: skipped.length,
				indexed: 0,
				pendingDecrypt: 0,
			});
			for (const [listener] of schedulers[0].subscribe.mock.calls) listener();
		};
		const reportDone = (options: { skipped?: string[] } = {}) => report(options);
		return {
			backend,
			session,
			runtime,
			scheduler: schedulers[0],
			schedulers,
			setNow: (at: number) => {
				clock = at;
			},
			saved,
			savedRooms: () => savedRooms,
			roomsAtStart,
			report,
			reportDone,
			onError,
		};
	};

	it('empties every room before the crawler starts when the last full catch-up is older than the deletion records', async () => {
		const { backend, scheduler, roomsAtStart } = await setup(NOW - REINDEX_AFTER_MS - DAY);

		expect(scheduler.start).toHaveBeenCalledTimes(1);
		expect(roomsAtStart).toEqual([[]]);
		expect(await backend.getRoomState('r1')).toBeUndefined();
		expect(await backend.search({ text: 'deleted', rid: 'r1', order: 'recent', limit: 10 })).toEqual([]);
	});

	it('empties every room of an index with no known catch-up time', async () => {
		const { backend } = await setup(undefined);

		expect(await backend.listRooms()).toEqual([]);
	});

	it('empties every room when the last catch-up time is in the future, saved with a clock that was ahead', async () => {
		const { backend } = await setup(NOW + DAY);

		expect(await backend.listRooms()).toEqual([]);
	});

	it('keeps the rooms after a recent catch-up', async () => {
		const { backend, scheduler } = await setup(NOW - DAY);

		expect(scheduler.start).toHaveBeenCalledTimes(1);
		expect(await backend.listRooms()).toEqual(['r1']);
	});

	it('saves the start time of the catch-up when the crawler has nothing left to do', async () => {
		const { saved, reportDone } = await setup(NOW - DAY);
		expect(saved).toEqual([]);

		reportDone();
		reportDone();

		expect(saved).toEqual([NOW]);
	});

	it('saves the start time once every room caught up, while the history backfill still runs', async () => {
		const { saved, report } = await setup(NOW - DAY);

		report({ status: 'indexing', caughtUp: false });
		expect(saved).toEqual([]);

		report({ status: 'indexing' });
		expect(saved).toEqual([NOW]);
	});

	it('saves the time when a room was skipped after an error, and keeps the time of the last catch-up of that room', async () => {
		const { saved, savedRooms, reportDone } = await setup(NOW - DAY);

		reportDone({ skipped: ['r1'] });

		expect(saved).toEqual([NOW]);
		expect(savedRooms()).toEqual({ r1: NOW - DAY });

		reportDone({ skipped: ['r1'] });
		expect(savedRooms()).toEqual({ r1: NOW - DAY });
	});

	it('forgets the time of a skipped room once a catch-up covered it', async () => {
		const { savedRooms, reportDone } = await setup(NOW - DAY, { skippedRooms: { r1: NOW - 2 * DAY } });

		reportDone();

		expect(savedRooms()).toEqual({});
	});

	it('empties only the skipped rooms whose last catch-up is older than the deletion records, at the next open', async () => {
		const stale = await setup(NOW - DAY, { skippedRooms: { r1: NOW - REINDEX_AFTER_MS - DAY } });
		expect(await stale.backend.listRooms()).toEqual([]);
		expect(stale.savedRooms()).toEqual({ r1: NOW });
		expect(stale.saved).toEqual([]);

		const recent = await setup(NOW - DAY, { skippedRooms: { r1: NOW - 2 * DAY } });
		expect(await recent.backend.listRooms()).toEqual(['r1']);
	});

	it('saves no time when the rooms could not be emptied, so the next reconnect or open tries again', async () => {
		const { backend, session, scheduler, saved, reportDone, onError, runtime } = await setup(undefined, { failRemove: true });

		expect(onError).toHaveBeenCalled();
		expect(scheduler.start).toHaveBeenCalledTimes(1);
		expect(backend.removeRoom).toHaveBeenCalledTimes(1);
		reportDone();

		expect(saved).toEqual([]);

		session.set(undefined);
		session.set(backend);
		await runtime.whenSettled();

		expect(backend.removeRoom).toHaveBeenCalledTimes(2);
		expect(backend.removeRoom).toHaveBeenLastCalledWith('r1');
	});

	it('catches up the rooms after a short disconnect, and empties them after one longer than the deletion records are kept', async () => {
		const { backend, runtime, scheduler, schedulers, setNow, saved, reportDone } = await setup(NOW - DAY);
		reportDone();
		expect(saved).toEqual([NOW]);

		setNow(NOW + DAY);
		runtime.onReconnect();
		await runtime.whenSettled();
		expect(scheduler.requestCatchUpBetweenBackfill).toHaveBeenCalledTimes(1);
		expect(await backend.listRooms()).toEqual(['r1']);

		setNow(NOW + REINDEX_AFTER_MS + DAY);
		runtime.onReconnect();
		await runtime.whenSettled();

		expect(scheduler.requestCatchUpBetweenBackfill).toHaveBeenCalledTimes(1);
		expect(await backend.listRooms()).toEqual([]);
		expect(schedulers).toHaveLength(2);
		expect(schedulers[1].start).toHaveBeenCalledTimes(1);
		expect(runtime.getSearchableBackend()).toBe(backend);
		expect(saved).toEqual([NOW]);
	});

	it('advances the catch-up time at most once an hour while connected and caught up, so a reconnect after weeks online keeps the rooms', async () => {
		const HOUR = DAY / 24;
		const { backend, runtime, scheduler, setNow, saved, reportDone } = await setup(NOW - DAY);
		reportDone();
		setNow(NOW + HOUR / 2);
		reportDone();
		expect(saved).toEqual([NOW]);

		const online = NOW + REINDEX_AFTER_MS + DAY;
		for (let at = NOW + HOUR; at <= online; at += HOUR) {
			setNow(at);
			reportDone();
		}
		runtime.onReconnect();
		await runtime.whenSettled();

		expect(saved.at(-1)).toBe(online);
		expect(await backend.listRooms()).toEqual(['r1']);
		expect(scheduler.requestCatchUpBetweenBackfill).toHaveBeenCalledTimes(1);
	});

	it('saves the time when the connection drops, so only the time offline counts at the reconnect', async () => {
		const { backend, runtime, setNow, saved, reportDone } = await setup(NOW - DAY);
		reportDone();

		setNow(NOW + 10 * DAY);
		runtime.onDisconnect();
		expect(saved).toEqual([NOW, NOW + 10 * DAY]);

		setNow(NOW + 30 * DAY);
		runtime.onReconnect();
		await runtime.whenSettled();
		expect(await backend.listRooms()).toEqual(['r1']);
	});

	it('does not advance the catch-up time while some indexed room gets no live deletes', async () => {
		const { runtime, setNow, saved, reportDone } = await setup(NOW - DAY, { deletesAreLive: () => false });
		reportDone();

		setNow(NOW + 2 * DAY);
		reportDone();
		runtime.onDisconnect();

		expect(saved).toEqual([NOW]);
	});

	it('does not advance the catch-up time after some room got no live deletes for a while, until the next catch-up of every room', async () => {
		const streams = createSearchIndexDeleteStreams({
			maxRooms: 1,
			subscribe: () => () => undefined,
			onDelete: jest.fn(),
			onDeleteBulk: jest.fn(),
		});
		const { runtime, setNow, saved, reportDone } = await setup(NOW - DAY, {
			deletesAreLive: () => streams.followsAll(),
			onCatchUpStart: () => streams.noteCatchUpStart(),
		});
		reportDone();
		// The user closes r2 while the only stream follows r1, then opens r1.
		streams.sync(new Set(['r1', 'r2']));
		streams.sync(new Set(['r2']));

		setNow(NOW + DAY);
		reportDone();
		runtime.onDisconnect();
		expect(saved).toEqual([NOW]);

		runtime.onReconnect();
		reportDone();
		setNow(NOW + 2 * DAY);
		reportDone();
		expect(saved).toEqual([NOW, NOW + DAY, NOW + 2 * DAY]);
	});

	it('keeps the own time of a skipped room while the connected time advances', async () => {
		const { setNow, saved, savedRooms, report } = await setup(NOW - DAY);
		report({ skipped: ['r1'] });
		setNow(NOW + 2 * DAY);
		report({ skipped: ['r1'] });

		expect(saved).toEqual([NOW, NOW + 2 * DAY]);
		expect(savedRooms()).toEqual({ r1: NOW - DAY });
	});

	it('empties a room at the next reconnect when it was caught up only after its deletion records could be gone', async () => {
		const { backend, runtime, setNow, savedRooms, report } = await setup(NOW - DAY, { skippedRooms: { r1: NOW - 2 * DAY } });
		report({ skipped: ['r1'] });
		setNow(NOW + REINDEX_AFTER_MS - DAY);
		report();
		expect(savedRooms()).toEqual({ r1: NOW - 2 * DAY });
		expect(await backend.listRooms()).toEqual(['r1']);

		runtime.onReconnect();
		await runtime.whenSettled();

		expect(await backend.listRooms()).toEqual([]);
	});

	it('gives the removals that the stopped scheduler did not finish to the new one, after a reconnect', async () => {
		let savedRooms: Record<string, number> = {};
		const { schedulers, runtime } = stubRuntime({ name: 'A', removeRoom: async () => undefined } as unknown as ISearchIndexBackend, {
			now: () => NOW,
			syncTime: {
				read: () => NOW,
				write: () => undefined,
				readRooms: () => ({ ...savedRooms }),
				writeRooms: (rooms) => {
					savedRooms = rooms;
					return true;
				},
			},
		});
		await runtime.whenSettled();
		schedulers[0].scheduler.getUnremovedRooms.mockReturnValue(['left']);
		savedRooms = { stale: 0 };

		runtime.onReconnect();
		await runtime.whenSettled();

		expect(schedulers).toHaveLength(2);
		expect(schedulers[1].scheduler.removeRoom.mock.calls).toEqual([['left', { absent: true }]]);
	});

	it('does not bring back the time of a room that was removed while an out-of-date room is emptied', async () => {
		const tooOld = NOW - REINDEX_AFTER_MS - DAY;
		let savedRooms: Record<string, number> = { r1: tooOld, r2: NOW - DAY };
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: 'u1' });
		jest.spyOn(backend, 'removeRoom').mockImplementation(async () => {
			savedRooms = { r1: tooOld };
		});
		const writeRooms = jest.fn((rooms: Record<string, number>) => {
			savedRooms = rooms;
			return true;
		});
		const runtime = createSearchIndexRuntime({
			session: createSessionStub(backend),
			writer: { remove: async () => undefined, flush: async () => undefined },
			syncMessages: jest.fn(),
			decryptMessage: async (message) => message,
			getRooms: () => [],
			syncTime: { read: () => NOW, write: () => undefined, readRooms: () => ({ ...savedRooms }), writeRooms },
			now: () => NOW,
		});
		await runtime.whenSettled();

		expect(writeRooms).toHaveBeenNthCalledWith(1, { r1: NOW });
		runtime.dispose();
	});

	describe('when the user removes a skipped room from the index', () => {
		const removeSkippedRoom = async ({ failRemove = false } = {}) => {
			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u1' });
			// The live messages of a room are indexed before its first history page saves a state.
			await backend.upsert([{ id: 'm1', rid: 'r1', uid: 'u2', username: 'bob', ts: NOW, updatedAt: NOW, kind: 'text', body: 'live' }]);
			const removeRoom = jest.spyOn(backend, 'removeRoom');
			if (failRemove) removeRoom.mockRejectedValue(new Error('disk full'));
			let savedRooms: Record<string, number> = { r1: NOW - DAY };
			const runtime = createSearchIndexRuntime({
				session: createSessionStub(backend),
				writer: { remove: async () => undefined, flush: async () => undefined },
				syncMessages: jest.fn(),
				decryptMessage: async (message) => message,
				getRooms: () => [],
				syncTime: {
					read: () => NOW,
					write: () => undefined,
					readRooms: () => ({ ...savedRooms }),
					writeRooms: (rooms) => {
						savedRooms = rooms;
						return true;
					},
				},
				now: () => NOW,
			});
			await runtime.whenSettled();
			await runtime.onRoomRemoved('r1');
			return { runtime, removeRoom, savedRooms: () => savedRooms };
		};

		it('forgets its old time, so the room is not emptied again after the user chooses it again', async () => {
			const { runtime, savedRooms } = await removeSkippedRoom();

			expect(savedRooms()).toEqual({});
			runtime.dispose();
		});

		it('keeps its old time until a later try removes the rows, also when the room has no saved state', async () => {
			const { runtime, removeRoom, savedRooms } = await removeSkippedRoom({ failRemove: true });
			expect(savedRooms()).toEqual({ r1: NOW - DAY });

			const schedulerIsIdle = () => new Promise((resolve) => setTimeout(resolve, 0));
			await schedulerIsIdle();
			removeRoom.mockRestore();
			runtime.requestRoomCatchUp('r1');
			await schedulerIsIdle();

			expect(savedRooms()).toEqual({});
			runtime.dispose();
		});
	});

	it('keeps the local search off while the rooms of an out-of-date index could not be emptied', async () => {
		const { backend, runtime } = await setup(undefined, { failRemove: true });

		expect(await backend.listRooms()).toEqual(['r1']);
		expect(runtime.getSearchableBackend()).toBeUndefined();
	});

	it.each([
		['the open', undefined],
		['a reconnect', NOW - DAY],
	])(
		'empties the out-of-date rooms at the next reconnect when that failed at %s, and then saves the catch-up time',
		async (_when, syncedAt) => {
			const { backend, runtime, schedulers, saved, setNow } = await setup(syncedAt, { failRemove: true });
			setNow(NOW + REINDEX_AFTER_MS + DAY);
			if (syncedAt !== undefined) {
				runtime.onReconnect();
				await runtime.whenSettled();
			}
			expect(runtime.getSearchableBackend()).toBeUndefined();

			jest.mocked(backend.removeRoom).mockRestore();
			runtime.onReconnect();
			await runtime.whenSettled();

			expect(await backend.listRooms()).toEqual([]);
			expect(runtime.getSearchableBackend()).toBe(backend);
			const last = schedulers[schedulers.length - 1];
			last.isCaughtUp.mockReturnValue(true);
			for (const [listener] of last.subscribe.mock.calls) listener();
			expect(saved).toEqual([NOW + REINDEX_AFTER_MS + DAY]);
		},
	);

	it('turns the local search off at a reconnect with an out-of-date index, before the request in flight ends', async () => {
		const { backend, runtime, scheduler, setNow } = await setup(NOW - DAY);
		let endRequest: () => void = () => undefined;
		scheduler.stop.mockReturnValue(
			new Promise((resolve) => {
				endRequest = () => resolve(undefined);
			}),
		);
		const listener = jest.fn();
		runtime.subscribe(listener);

		setNow(NOW + REINDEX_AFTER_MS + DAY);
		runtime.onReconnect();
		expect(runtime.getSearchableBackend()).toBeUndefined();
		expect(listener).toHaveBeenCalled();

		endRequest();
		await runtime.whenSettled();
		expect(runtime.getSearchableBackend()).toBe(backend);
	});

	it.each([
		['every room', NOW + REINDEX_AFTER_MS + DAY],
		['the skipped rooms', NOW + REINDEX_AFTER_MS - 1.5 * DAY],
	])('leaves the saved room times alone when the index closes while %s are emptied: they are of the next user', async (_which, at) => {
		const times = { r1: NOW - 2 * DAY };
		const { backend, session, runtime, savedRooms, setNow } = await setup(NOW - DAY, { skippedRooms: times });
		session.set(undefined);
		let endRemoval: () => void = () => undefined;
		const removeRoom = jest.spyOn(backend, 'removeRoom').mockReturnValue(
			new Promise<void>((resolve) => {
				endRemoval = resolve;
			}),
		);
		setNow(at);
		session.set(backend);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(removeRoom).toHaveBeenCalledTimes(1);

		session.set(undefined);
		endRemoval();
		await runtime.whenSettled();

		expect(savedRooms()).toEqual({ r1: NOW - 2 * DAY });
	});

	it('catches up a room whose live delete failed, and no other delete', async () => {
		const { runtime, scheduler } = await setup(NOW - DAY);

		await runtime.followLiveDelete('r1', Promise.resolve());
		expect(scheduler.requestCatchUpBetweenBackfill).not.toHaveBeenCalled();

		await runtime.followLiveDelete('r1', Promise.reject(new Error('index busy')));
		expect(scheduler.requestCatchUpBetweenBackfill).toHaveBeenCalledWith(['r1']);
	});

	it('gives the local search the index once its out-of-date rooms are emptied, or at once when it is recent', async () => {
		expect((await setup(undefined)).runtime.getSearchableBackend()).toBeDefined();
		expect((await setup(NOW - DAY)).runtime.getSearchableBackend()).toBeDefined();
	});
});

describe('createSearchIndexRuntime with the admin depth limit', () => {
	const MONTH = YEAR / 12;

	const backfill = async (getMaxAgeMs: (() => number | undefined) | undefined) => {
		jest.useFakeTimers({ now: NOW });
		try {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			server.addHistory('old', 'r1', NOW - YEAR);
			server.addHistory('recent', 'r1', NOW - 2 * MONTH);
			for (let i = 0; i < 5; i++) server.addHistory(`m${i}`, 'r1', NOW - 1000 * (i + 1));

			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u1' });
			const session = createSessionStub();
			const queued: IMessage[] = [];

			const runtime = createSearchIndexRuntime({
				session,
				writer: {
					remove: async () => undefined,
					flush: async () => {
						await backend.upsert(
							queued.splice(0).map((message) => ({
								id: message._id,
								rid: message.rid,
								uid: message.u._id,
								username: message.u.username,
								ts: new Date(message.ts).getTime(),
								updatedAt: new Date(message._updatedAt).getTime(),
								kind: 'text' as const,
								body: `plain ${message._id}`,
							})),
						);
					},
				},
				syncMessages: (params) => server.syncMessages(params),
				decryptMessage: async (message) => {
					const decrypted = { ...message, e2e: 'done' } as IMessage;
					queued.push(decrypted);
					return decrypted;
				},
				getRooms: () => [{ rid: 'r1', lastActivityAt: NOW }],
				getMaxAgeMs,
			});

			session.set(backend);
			await jest.advanceTimersByTimeAsync(5 * 60_000);
			const found = async (id: string) => (await backend.search({ text: `plain ${id}` })).some((hit) => hit.id === id);
			const result = { old: await found('old'), recent: await found('recent'), m0: await found('m0') };
			runtime.dispose();
			return result;
		} finally {
			jest.useRealTimers();
		}
	};

	it('does not index messages older than the depth that the admin set', async () => {
		expect(await backfill(() => 6 * MONTH)).toEqual({ old: false, recent: true, m0: true });
	});

	it('indexes the whole history when no depth is set', async () => {
		expect(await backfill(undefined)).toEqual({ old: true, recent: true, m0: true });
	});

	it('indexes only new messages with a depth of 0 months', async () => {
		expect(await backfill(() => 0)).toEqual({ old: false, recent: false, m0: false });
	});

	it.each([
		['a deeper history set before the next start', 'start', 2 * YEAR, true],
		['a deeper history set while the crawler runs', 'restart', 2 * YEAR, true],
		['the same history at the next start', 'start', 6 * MONTH, false],
	] as const)('reads a room that the depth stopped again only after the depth grew: %s', async (_case, when, nextMaxAgeMs, reopened) => {
		jest.useFakeTimers({ now: NOW });
		try {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			server.addHistory('old', 'r1', NOW - YEAR);
			server.addHistory('recent', 'r1', NOW - 2 * MONTH);

			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u1' });
			const session = createSessionStub();
			const queued: IMessage[] = [];
			let maxAgeMs = 6 * MONTH;

			const runtime = createSearchIndexRuntime({
				session,
				writer: {
					remove: async () => undefined,
					flush: async () => {
						await backend.upsert(
							queued.splice(0).map((message) => ({
								id: message._id,
								rid: message.rid,
								uid: message.u._id,
								username: message.u.username,
								ts: new Date(message.ts).getTime(),
								updatedAt: new Date(message._updatedAt).getTime(),
								kind: 'text' as const,
								body: `plain ${message._id}`,
							})),
						);
					},
				},
				syncMessages: (params) => server.syncMessages(params),
				decryptMessage: async (message) => {
					const decrypted = { ...message, e2e: 'done' } as IMessage;
					queued.push(decrypted);
					return decrypted;
				},
				getRooms: () => [{ rid: 'r1', lastActivityAt: NOW }],
				getMaxAgeMs: () => maxAgeMs,
			});
			const found = async (id: string) => (await backend.search({ text: `plain ${id}` })).some((hit) => hit.id === id);

			session.set(backend);
			await jest.advanceTimersByTimeAsync(5 * 60_000);
			expect(await found('old')).toBe(false);
			const limited = { backfillDone: true, limitedSince: NOW - 6 * MONTH, limitedBy: { maxAgeMs: 6 * MONTH } };
			expect(await backend.getRoomState('r1')).toMatchObject(limited);

			if (when === 'start') {
				session.set(undefined);
				maxAgeMs = nextMaxAgeMs;
				session.set(backend);
			} else {
				maxAgeMs = nextMaxAgeMs;
				runtime.restartScheduler();
			}
			await jest.advanceTimersByTimeAsync(5 * 60_000);

			expect(await found('old')).toBe(reopened);
			const state = await backend.getRoomState('r1');
			expect(state?.backfillDone).toBe(true);
			expect(state?.limitedSince).toBe(reopened ? undefined : NOW - 6 * MONTH);
			runtime.dispose();
		} finally {
			jest.useRealTimers();
		}
	});
});

describe('createSearchIndexRuntime with the admin tuning', () => {
	const crawl = async (getTuning: (() => SearchIndexTuning) | undefined) => {
		jest.useFakeTimers({ now: NOW });
		try {
			const server = createSyncMessagesServerMock({ startAt: NOW });
			for (let i = 0; i < 300; i++) server.addHistory(`m${i}`, 'r1', NOW - 1000 * (i + 1));

			const backend = createFakeSearchIndexBackend();
			await backend.open({ userId: 'u1' });
			const session = createSessionStub();
			const requests: { at: number; count: number }[] = [];
			// The first request fails with a server error, as `fetch` reports it: the `Response`.
			let failure: unknown = { status: 503, headers: { get: () => null } };

			const runtime = createSearchIndexRuntime({
				session,
				writer: { remove: async () => undefined, flush: async () => undefined },
				syncMessages: async (params) => {
					requests.push({ at: Date.now(), count: params.count });
					if (failure) {
						const error = failure;
						failure = undefined;
						throw error;
					}
					return server.syncMessages(params);
				},
				decryptMessage: async (message) => ({ ...message, e2e: 'done' }) as IMessage,
				getRooms: () => [{ rid: 'r1', lastActivityAt: NOW }],
				getTuning,
			});

			session.set(backend);
			await jest.advanceTimersByTimeAsync(60_000);
			runtime.dispose();
			return {
				counts: requests.map(({ count }) => count),
				gaps: requests.slice(1).map(({ at }, i) => at - requests[i].at),
				backfillDone: (await backend.getRoomState('r1'))?.backfillDone,
			};
		} finally {
			jest.useRealTimers();
		}
	};

	it('uses the default pause, page size, back-off and no message limit without tuning', async () => {
		const { counts, gaps, backfillDone } = await crawl(undefined);

		// A failed page, the 300 messages of backfill in pages of 100 and an empty last page, then the catch-up: no message
		// limit stops the backfill.
		expect(counts).toEqual([100, 100, 100, 100, 100, 100]);
		expect(backfillDone).toBe(true);
		// The first request fails: the back-off starts between 5 and 10 seconds. Then the pause is 12 seconds.
		expect(gaps[0]).toBeGreaterThanOrEqual(5000);
		expect(gaps[0]).toBeLessThanOrEqual(10_000);
		expect(gaps[1]).toBe(12_000);
	});

	it('uses the pause, page size, back-off and message limit of the tuning', async () => {
		const { counts, gaps, backfillDone } = await crawl(() => ({
			pauseMs: 1000,
			pageSize: 20,
			maxBackfillMessagesPerRoom: 50,
			backoffBaseMs: 2000,
			backoffMaxMs: 2000,
		}));

		// A failed page, 50 messages of backfill in pages of 20, then the catch-up (updates, deletes) with full pages.
		expect(counts).toEqual([20, 20, 20, 10, 20, 20]);
		expect(gaps[0]).toBeGreaterThanOrEqual(1000);
		expect(gaps[0]).toBeLessThanOrEqual(2000);
		expect(gaps.slice(1)).toEqual([1000, 1000, 1000, 1000]);
		expect(backfillDone).toBe(true);
	});
});

describe('searchIndexTuningFromPreferences', () => {
	const tuningOf = (values: Record<string, unknown>) =>
		searchIndexTuningFromPreferences(values as unknown as Parameters<typeof searchIndexTuningFromPreferences>[0]);

	it('gives the defaults when no value is stored', () => {
		expect(tuningOf({})).toEqual({
			pauseMs: 12_000,
			pageSize: 100,
			maxBackfillMessagesPerRoom: undefined,
			backoffBaseMs: 10_000,
			backoffMaxMs: 600_000,
		});
	});

	it('uses the values of the preferences', () => {
		expect(
			tuningOf({
				pauseSeconds: 3,
				pageSize: 50,
				maxMessagesPerRoom: 2000,
				backoffMinSeconds: 5,
				backoffMaxSeconds: 120,
			}),
		).toEqual({ pauseMs: 3000, pageSize: 50, maxBackfillMessagesPerRoom: 2000, backoffBaseMs: 5000, backoffMaxMs: 120_000 });
	});

	it('clamps each value to its safe range', () => {
		expect(
			tuningOf({
				pauseSeconds: 0,
				pageSize: 5000,
				maxMessagesPerRoom: 0,
				backoffMinSeconds: -4,
				backoffMaxSeconds: 0,
			}),
		).toEqual({ pauseMs: 1000, pageSize: 100, maxBackfillMessagesPerRoom: undefined, backoffBaseMs: 1000, backoffMaxMs: 1000 });

		expect(
			tuningOf({
				pauseSeconds: 0.2,
				pageSize: 1,
				maxMessagesPerRoom: -5,
				backoffMinSeconds: 30,
				backoffMaxSeconds: 20,
			}),
		).toEqual({ pauseMs: 1000, pageSize: 10, maxBackfillMessagesPerRoom: undefined, backoffBaseMs: 30_000, backoffMaxMs: 30_000 });
	});

	it('gives the default for a value that is not a number', () => {
		expect(
			tuningOf({
				pauseSeconds: '1',
				pageSize: Number.NaN,
				backoffMinSeconds: null,
				backoffMaxSeconds: Number.POSITIVE_INFINITY,
			}),
		).toMatchObject({ pauseMs: 12_000, pageSize: 100, backoffBaseMs: 10_000, backoffMaxMs: 600_000 });
	});
});

describe('backfillMonthsToMaxAgeMs', () => {
	it('turns months into milliseconds, and 0, negative or invalid values into 1 month', () => {
		const oneMonth = backfillMonthsToMaxAgeMs(1);
		expect(backfillMonthsToMaxAgeMs(12)).toBe(YEAR + 6 * 60 * 60 * 1000);
		expect(oneMonth).toBe(backfillMonthsToMaxAgeMs(12) / 12);
		expect(backfillMonthsToMaxAgeMs(0)).toBe(oneMonth);
		expect(backfillMonthsToMaxAgeMs(-3)).toBe(oneMonth);
		expect(backfillMonthsToMaxAgeMs(Number.NaN)).toBe(oneMonth);
		expect(backfillMonthsToMaxAgeMs(undefined)).toBe(oneMonth);
	});
});

describe('createSyncMessagesFetcher', () => {
	const credentials = { 'X-User-Id': 'u1', 'X-Auth-Token': 't1' };

	/** A `fetch` Response (jsdom has no `Response` class). */
	const fakeResponse = (status: number, body: unknown, headers: Record<string, string> = {}) =>
		({
			ok: status >= 200 && status < 300,
			status,
			headers: { get: (name: string) => headers[name] ?? null },
			json: async () => body,
		}) as unknown as Response;

	it('rejects with the Response, so the scheduler sees the status and the rate-limit headers', async () => {
		const response = fakeResponse(429, { success: false }, { 'X-RateLimit-Reset': '123' });
		const fetchSyncMessages = createSyncMessagesFetcher({
			baseUrl: 'https://chat.example',
			getCredentials: () => credentials,
			fetch: async () => response,
		});

		const error = await fetchSyncMessages({ roomId: 'r1', type: 'UPDATED', count: 10, previous: '5' }).catch((e) => e);

		expect(error).toBe(response);
		expect(error.status).toBe(429);
		expect(error.headers.get('X-RateLimit-Reset')).toBe('123');
	});

	it('sends no request without credentials, and rejects as a 401 so the scheduler retries later', async () => {
		const fetchMock = jest.fn();
		const fetchSyncMessages = createSyncMessagesFetcher({
			baseUrl: 'https://chat.example',
			getCredentials: () => undefined,
			fetch: fetchMock,
		});

		const error = await fetchSyncMessages({ roomId: 'r1', type: 'UPDATED', count: 10, previous: '5' }).catch((e) => e);

		expect(fetchMock).not.toHaveBeenCalled();
		expect(error.status).toBe(401);
	});

	describe('with a server that stops answering', () => {
		beforeEach(() => {
			jest.useFakeTimers();
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		/** Like `fetch`, rejects when the signal of the request aborts. */
		const untilAborted = (init?: RequestInit) =>
			new Promise<never>((_resolve, reject) => {
				init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
			});

		it.each([
			['the answer', (_url: string, init?: RequestInit) => untilAborted(init)],
			[
				'the body of the answer',
				async (_url: string, init?: RequestInit) =>
					({ ...fakeResponse(200, undefined), json: () => untilAborted(init) }) as unknown as Response,
			],
		])('rejects when %s does not come within the time limit', async (_case, fetchFn) => {
			const fetchSyncMessages = createSyncMessagesFetcher({
				baseUrl: 'https://chat.example',
				getCredentials: () => credentials,
				fetch: fetchFn as typeof fetch,
			});

			const result = fetchSyncMessages({ roomId: 'r1', type: 'UPDATED', count: 10, previous: '5' }).then(
				() => 'resolved',
				(error) => error.status,
			);
			await jest.advanceTimersByTimeAsync(SYNC_MESSAGES_TIMEOUT_MS);

			// A request timeout, which the scheduler tries again without a limit.
			expect(await result).toBe(408);
		});

		it('stops its timer when the request fails, and reports the failure itself', async () => {
			const failure = new TypeError('Failed to fetch');
			const fetchSyncMessages = createSyncMessagesFetcher({
				baseUrl: 'https://chat.example',
				getCredentials: () => credentials,
				fetch: () => Promise.reject(failure),
			});

			await expect(fetchSyncMessages({ roomId: 'r1', type: 'UPDATED', count: 10, previous: '5' })).rejects.toBe(failure);
			expect(jest.getTimerCount()).toBe(0);
		});

		it('keeps the time limit on the body of a failed answer, which the scheduler reads', async () => {
			let signal: AbortSignal | null | undefined;
			const fetchSyncMessages = createSyncMessagesFetcher({
				baseUrl: 'https://chat.example',
				getCredentials: () => credentials,
				fetch: async (_url, init) => {
					signal = init?.signal;
					return fakeResponse(400, undefined);
				},
			});

			await fetchSyncMessages({ roomId: 'r1', type: 'UPDATED', count: 10, previous: '5' }).catch(() => undefined);
			await jest.advanceTimersByTimeAsync(SYNC_MESSAGES_TIMEOUT_MS);

			expect(signal?.aborted).toBe(true);
		});
	});

	it('sends the cursor and the credentials, and maps the dates of the messages', async () => {
		const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) =>
			fakeResponse(200, {
				success: true,
				result: {
					updated: [{ _id: 'm1', rid: 'r1', msg: 'x', ts: '2025-10-26T12:00:00.000Z', _updatedAt: '2025-10-26T12:00:00.000Z', u: {} }],
					deleted: [],
					cursor: { next: '1', previous: null },
				},
			}),
		);
		const fetchSyncMessages = createSyncMessagesFetcher({
			baseUrl: 'https://chat.example',
			getCredentials: () => credentials,
			fetch: fetchMock as unknown as typeof fetch,
		});

		const page = await fetchSyncMessages({ roomId: 'r1', type: 'UPDATED', count: 10, previous: '5' });

		const [url, init] = fetchMock.mock.calls[0];
		const sent = new URL(url);
		expect(sent.pathname).toBe('/api/v1/chat.syncMessages');
		expect(Object.fromEntries(sent.searchParams)).toEqual({ roomId: 'r1', type: 'UPDATED', count: '10', previous: '5' });
		expect(init?.headers).toMatchObject(credentials);
		expect(page.updated[0].ts).toBeInstanceOf(Date);
		expect(page.updated[0]._updatedAt).toBeInstanceOf(Date);
		expect(page.cursor).toEqual({ next: '1', previous: null });
	});

	const fetchPageWith = (headers: Record<string, string>) =>
		createSyncMessagesFetcher({
			baseUrl: 'https://chat.example',
			getCredentials: () => credentials,
			fetch: async () => fakeResponse(200, { success: true, result: { updated: [], deleted: [] } }, headers),
		})({ roomId: 'r1', type: 'UPDATED', count: 10, previous: '5' });

	it('gives the rate-limit headers of a successful answer to the scheduler', async () => {
		const page = await fetchPageWith({ 'X-RateLimit-Limit': '10', 'X-RateLimit-Remaining': '4', 'X-RateLimit-Reset': '1700000060000' });

		expect(page.rateLimit).toEqual({ limit: 10, remaining: 4, resetAt: 1700000060000 });
	});

	it.each([
		['no headers', {}],
		[
			'an empty limit (the server has no limit for the route)',
			{ 'X-RateLimit-Limit': '', 'X-RateLimit-Remaining': '4', 'X-RateLimit-Reset': '1' },
		],
		['a reset that is not a number', { 'X-RateLimit-Limit': '10', 'X-RateLimit-Remaining': '4', 'X-RateLimit-Reset': 'soon' }],
		['no remaining header', { 'X-RateLimit-Limit': '10', 'X-RateLimit-Reset': '1' }],
	])('gives no rate limit for %s', async (_case, headers) => {
		const page = await fetchPageWith(headers);

		expect(page).not.toHaveProperty('rateLimit');
	});
});

describe('toSearchIndexRooms', () => {
	it('keeps only encrypted rooms, with the time of their last message', () => {
		expect(
			toSearchIndexRooms([
				{ rid: 'enc', encrypted: true, lm: new Date(2000) },
				{ rid: 'plain', encrypted: false, lm: new Date(3000) },
				{ rid: 'enc-no-lm', encrypted: true, lastMessage: { ts: '1970-01-01T00:00:01.000Z' } },
			]),
		).toEqual([
			{ rid: 'enc', lastActivityAt: 2000 },
			{ rid: 'enc-no-lm', lastActivityAt: 1000 },
		]);
	});

	it('keeps an unencrypted room whose rows stay, for its catch-up only', () => {
		expect(
			toSearchIndexRooms(
				[
					{ rid: 'enc', encrypted: true, lm: new Date(2000) },
					{ rid: 'turned-off', encrypted: false, lm: new Date(3000) },
					{ rid: 'plain', encrypted: false, lm: new Date(4000) },
				],
				new Set(['enc', 'turned-off']),
			),
		).toEqual([
			{ rid: 'enc', lastActivityAt: 2000 },
			{ rid: 'turned-off', lastActivityAt: 3000, catchUpOnly: true },
		]);
	});
});
