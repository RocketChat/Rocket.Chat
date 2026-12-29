import type { IMessage } from '@rocket.chat/core-typings';
import type { ISearchIndexBackend } from '@rocket.chat/desktop-api';
import type { E2EESearchRoomBackfill } from '@rocket.chat/ui-contexts';

import type { SearchIndexCrawler, SyncMessagesRateLimit } from './searchIndexCrawler';
import { isSearchIndexFullError } from './searchIndexWriter';

/** The server keeps deletion records (`rocketchat__trash`) for 30 days. */
export const DELETION_RECORDS_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

/** An encrypted room to index, with the time of its last message: the most recent rooms are indexed first. */
export type SearchIndexRoom = {
	rid: string;
	lastActivityAt: number;
	/** A room whose encryption was turned off keeps its rows current with its catch-up, and reads no more history. */
	catchUpOnly?: true;
};

export type SearchIndexProgress = {
	status: 'stopped' | 'indexing' | 'backing-off' | 'done';
	rooms: number;
	/** Rooms whose history backfill is complete. */
	roomsDone: number;
	/** Rooms that failed with an error that a retry does not fix: this run indexes them no more. */
	roomsSkipped: number;
	/** Messages indexed since `start`. */
	indexed: number;
	/** Messages that wait for their room key. */
	pendingDecrypt: number;
};

type SearchIndexSchedulerOptions = {
	crawler: Pick<
		SearchIndexCrawler,
		| 'backfillRoomPage'
		| 'catchUpRoomPage'
		| 'retryPendingDecrypt'
		| 'addPendingDecrypt'
		| 'countPendingDecrypt'
		| 'isBackfillDone'
		| 'forgetRoom'
	>;
	backend: Pick<ISearchIndexBackend, 'getRoomState' | 'setRoomState' | 'removeRoom'>;
	getRooms: () => SearchIndexRoom[];
	pauseMs?: number;
	backoffBaseMs?: number;
	backoffMaxMs?: number;
	random?: () => number;
	now?: () => number;
	/** How often an idle scheduler reads the room list again. */
	refreshMs?: number;
	onError?: (error: unknown) => void;
};

export type SearchIndexScheduler = {
	/** Starts indexing: a catch-up of every room, then the history backfill, one request at a time. */
	start(): void;
	/**
	 * Stops after the request in flight, if any. Resolves when that request has ended, with the room of the last request
	 * that this scheduler sent (`undefined` when it sent none).
	 */
	stop(): Promise<string | undefined>;
	/** Catches up the rooms again (every room when none is given), before any backfill page. */
	requestCatchUp(rids?: string[]): void;
	/**
	 * Catches up every room again, taking turns with the backfill pages, after a reconnect. A reconnect can come many
	 * times a day, and with many rooms the catch-ups alone take hours. Skipped rooms are tried again: the lost connection
	 * can be why they failed. With `rids`, it catches up only those rooms, and tries them again if an error skipped them.
	 */
	requestCatchUpBetweenBackfill(rids?: string[]): void;
	/** Reads the room list again after it changed. A room with new activity gets a catch-up, also while a backfill runs. */
	noteRoomActivity(): void;
	/** Starts the run again after a full index stopped it, when the user changed the rooms or asked for one. */
	resumeAfterFull(): void;
	/** The user opened the room or its search. Its backfill gets most of the pages until its history is done. */
	focusRoom(rid: string): void;
	/** Indexes the messages of the room that waited for its room key. */
	retryPendingDecrypt(rid: string): void;
	/** Keeps a live message that failed to decrypt (room key missing) for the retry of its room. */
	addPendingDecrypt(message: IMessage): void;
	/**
	 * Stops indexing the room and removes its rows, after the request in flight, so no page of the room lands after the remove.
	 * `absent` tells that the room was not in the room list when its removal started: if it is listed again, the user chose or
	 * joined it again, and its history is indexed again.
	 */
	removeRoom(rid: string, options?: { absent?: boolean }): Promise<void>;
	getProgress(): SearchIndexProgress;
	/** What this run does with the history of the room. A room with messages that wait for a lost key is `finished` too. */
	getRoomBackfill(rid: string): E2EESearchRoomBackfill;
	/**
	 * True when no room waits for a catch-up: every room caught up since the last start, reconnect or catch-up request.
	 * A room that an error skipped does not wait.
	 */
	isCaughtUp(): boolean;
	/** The listed rooms that are not caught up: an error skipped them in this run, or their old rows are not removed yet. */
	getSkippedRooms(): string[];
	/** The removed rooms whose rows are still in the index: their removal runs, or failed. */
	getUnremovedRooms(): string[];
	/** Calls the listener each time `getProgress` changes. Returns the function that removes it. */
	subscribe(listener: () => void): () => void;
};

/** The server's default REST rate limit for a route (`API_Enable_Rate_Limiter_Limit_Calls_Default` per `..._Time_Default`). */
const DEFAULT_RATE_LIMIT_CALLS = 10;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
/** The crawler uses at most this part of it, so the client's own `chat.syncMessages` calls keep their share. */
const RATE_LIMIT_SHARE = 0.5;
export const DEFAULT_PAUSE_MS = DEFAULT_RATE_LIMIT_WINDOW_MS / (DEFAULT_RATE_LIMIT_CALLS * RATE_LIMIT_SHARE);
export const DEFAULT_BACKOFF_BASE_MS = 10_000;
export const DEFAULT_BACKOFF_MAX_MS = 10 * 60_000;
export const DEFAULT_REFRESH_MS = 5 * 60_000;

/** Attempts for an error that is not a complete HTTP answer (a network failure, or a bug that a retry does not fix). */
const MAX_ATTEMPTS_WITHOUT_STATUS = 3;

const NOT_ALLOWED = 'error-not-allowed';

/** Backfill pages that opened rooms get in a row before one page goes to another room (3 of every 4 pages). */
const OPENED_ROOM_PAGES_PER_TURN = 3;
const MAX_OWED_PAUSES = 2;

type HttpErrorResponse = {
	status: number;
	headers?: { get(name: string): string | null };
	clone?(): { json(): Promise<unknown> };
};

type Failure =
	| { kind: 'retry'; retryAfterMs?: number; limited: boolean }
	| { kind: 'room-gone' }
	| { kind: 'skip-room' }
	| { kind: 'index-full' };

/** `waitForKey: false` indexes a page that failed to decrypt instead of waiting for the room key. */
type Job = { kind: 'catch-up' | 'backfill'; rid: string; waitForKey?: boolean; fromActivity?: boolean };

const isHttpErrorResponse = (error: unknown): error is HttpErrorResponse =>
	typeof error === 'object' && error !== null && typeof (error as { status?: unknown }).status === 'number';

const isNotAllowed = (body: unknown): boolean => {
	const { error, errorType } = (typeof body === 'object' && body !== null ? body : {}) as { error?: unknown; errorType?: unknown };
	return errorType === NOT_ALLOWED || error === NOT_ALLOWED;
};

/** The body of a failed answer did not arrive before the time limit of the request. */
const TIMED_OUT = Symbol('timed out');

const readJson = async (response: HttpErrorResponse): Promise<unknown> => {
	try {
		return await response.clone?.().json();
	} catch (error) {
		return (error as { name?: string } | undefined)?.name === 'AbortError' ? TIMED_OUT : undefined;
	}
};

/** How long the server asks the client to wait: `Retry-After` (seconds or a date), or the Rocket.Chat `X-RateLimit-Reset` time. */
const retryAfterOf = (response: HttpErrorResponse, now: number): number | undefined => {
	const retryAfter = response.headers?.get('Retry-After');
	if (retryAfter) {
		const seconds = Number(retryAfter);
		if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
		const date = Date.parse(retryAfter);
		if (!Number.isNaN(date)) return Math.max(0, date - now);
	}

	const resetAt = Number(response.headers?.get('X-RateLimit-Reset'));
	if (resetAt > 0) return Math.max(0, resetAt - now);

	return undefined;
};

const classify = async (error: unknown, now: number): Promise<Failure> => {
	if (isSearchIndexFullError(error)) return { kind: 'index-full' };
	if (!isHttpErrorResponse(error)) {
		return isNotAllowed(error) ? { kind: 'room-gone' } : { kind: 'retry', limited: true };
	}
	// A 401 is a login that expired or is not back yet, and a 408 a server that did not answer in time: a later try can pass.
	if (error.status === 401 || error.status === 408 || error.status === 429 || error.status >= 500) {
		return { kind: 'retry', retryAfterMs: retryAfterOf(error, now), limited: false };
	}
	if (error.status === 403) return { kind: 'room-gone' };
	// A room that the user left (or was removed from) answers 403. Some paths send 400 `error-not-allowed` instead.
	if (error.status === 400) {
		const body = await readJson(error);
		if (body === TIMED_OUT) return { kind: 'retry', limited: true };
		if (isNotAllowed(body)) return { kind: 'room-gone' };
	}
	return { kind: 'skip-room' };
};

/** Drives the search index crawler in the background, one request at a time with a pause between two requests. */
export const createSearchIndexScheduler = ({
	crawler,
	backend,
	getRooms,
	pauseMs = DEFAULT_PAUSE_MS,
	backoffBaseMs = DEFAULT_BACKOFF_BASE_MS,
	backoffMaxMs = DEFAULT_BACKOFF_MAX_MS,
	random = Math.random,
	now = Date.now,
	refreshMs = DEFAULT_REFRESH_MS,
	onError = () => undefined,
}: SearchIndexSchedulerOptions): SearchIndexScheduler => {
	let started = false;
	/** True after a full index stopped the run: a change of the rooms or a catch-up request starts it again, as space can be free. */
	let haltedFull = false;
	let generation = 0;
	let loop: Promise<void> = Promise.resolve();
	let inFlight: Promise<unknown> = Promise.resolve();
	let lastRequestRoom: string | undefined;

	const track = <T>(rid: string, call: Promise<T>): Promise<T> => {
		inFlight = call.catch(() => undefined);
		lastRequestRoom = rid;
		return call;
	};
	let status: SearchIndexProgress['status'] = 'stopped';
	let indexed = 0;
	let consecutiveFailures = 0;
	let jobAttempts = 0;
	let retryJob: Job | undefined;

	const backfillDone = new Map<string, boolean>();
	const removedRooms = new Set<string>();
	const purging = new Map<string, Promise<void>>();
	/** Removed rooms whose rows the index failed to remove: they are not indexed again before their removal succeeds. */
	const purgeFailed = new Set<string>();
	const skippedRooms = new Set<string>();
	const catchUpPending = new Set<string>();
	const catchUpAfterBackfill = new Set<string>();
	const keyArrived = new Set<string>();
	/** Rooms whose last page did not decrypt at all: they wait for their room key, with the checkpoint kept. */
	const waitingForKey = new Set<string>();
	/** Rooms that waited for their key until nothing else was left: they do not wait again. */
	const noKeyWait = new Set<string>();
	const seenActivity = new Map<string, number>();
	/** Removed rooms that were then absent from the room list: when one comes back, the user joined it again. */
	const absentAfterRemoval = new Set<string>();
	/** Rooms whose rows are not removed yet: they do not come back before that, as the removal also takes new rows and the state. */
	const removing = new Set<string>();
	const activityPending = new Map<string, number>();
	/** Rooms whose catch-up a reconnect asked for in the activity queue: the rooms are not caught up until it runs. */
	const reconnectCatchUp = new Set<string>();
	let activityMarks = 0;
	/**
	 * The activity mark of each room when its running catch-up started. The finished catch-up clears only that mark: activity
	 * or a reconnect after its start asks for another one, as the catch-up can be past the updates by then.
	 */
	const catchUpMarks = new Map<string, number | undefined>();
	/** True after a catch-up that activity asked for: the next turn goes to a backfill page, if one waits. */
	let lastJobFromActivity = false;
	let visitedThisPass = new Set<string>();
	/** The rooms that the user opened, the last one first. */
	let focusOrder: string[] = [];
	let openedRoomPagesInARow = 0;

	const listeners = new Set<() => void>();
	let wakeUp: (() => void) | undefined;
	let wakes = 0;
	let cancelSleep: (() => void) | undefined;
	// Pauses that the opened room's catch-up skipped. The next full pause repays them, so the rate limit holds.
	let owedPauses = 0;
	let pauseCanBeCut = false;
	let pauseCut = false;
	/** True when the next request waits for the reset of the server's rate-limit window. */
	let waitingForReset = false;

	const rooms = () =>
		getRooms()
			.filter(({ rid }) => !removedRooms.has(rid))
			.sort((a, b) => b.lastActivityAt - a.lastActivityAt);

	const unremovedRooms = () => new Set([...removing, ...purging.keys(), ...purgeFailed]);

	const computeProgress = (): SearchIndexProgress => {
		const current = rooms();
		return {
			status,
			rooms: current.length,
			roomsDone: current.filter(({ rid, catchUpOnly }) => catchUpOnly || backfillDone.get(rid) === true).length,
			roomsSkipped: current.filter(({ rid }) => skippedRooms.has(rid)).length,
			indexed,
			pendingDecrypt: crawler.countPendingDecrypt(new Set(current.map(({ rid }) => rid))),
		};
	};

	let progress = computeProgress();

	const publish = () => {
		progress = computeProgress();
		for (const listener of [...listeners]) listener();
	};

	const setStatus = (run: number, next: SearchIndexProgress['status']) => {
		if (run !== generation) return;
		status = next;
		publish();
	};

	const wake = () => {
		wakes++;
		const resolve = wakeUp;
		wakeUp = undefined;
		resolve?.();
	};

	const waitForSignal = (ms: number) =>
		new Promise<void>((resolve) => {
			const finish = () => {
				clearTimeout(timer);
				wakeUp = undefined;
				resolve();
			};
			const timer = setTimeout(finish, ms);
			wakeUp = finish;
		});

	const sleep = (ms: number) =>
		new Promise<void>((resolve) => {
			const finish = () => {
				clearTimeout(timer);
				cancelSleep = undefined;
				resolve();
			};
			const timer = setTimeout(finish, ms);
			cancelSleep = finish;
		});

	// A wrong or hostile header does not stop the crawler for longer than the longest back-off.
	const backoffDelay = (retryAfterMs?: number) => {
		const step = Math.min(backoffMaxMs, backoffBaseMs * 2 ** (consecutiveFailures - 1));
		const jittered = step / 2 + random() * (step / 2);
		return Math.round(Math.max(jittered, Math.min(retryAfterMs ?? 0, backoffMaxMs)));
	};

	/**
	 * Other devices at the same address and the client's own calls share the server's limit: once half of the window is
	 * used, the crawler waits for its reset, with jitter so that the devices do not all start again at once.
	 */
	const pauseAfter = (rateLimit: SyncMessagesRateLimit | undefined) => {
		waitingForReset = !!rateLimit && rateLimit.remaining <= Math.ceil(rateLimit.limit / 2);
		if (!rateLimit || !waitingForReset) return pauseMs;
		const untilReset = rateLimit.resetAt - now() + random() * pauseMs;
		return Math.round(Math.max(pauseMs, Math.min(untilReset, backoffMaxMs)));
	};

	/** A room that gets no first page has no start for its catch-up: it starts at the oldest delete that the server still has. */
	const loadBackfillStates = async () => {
		for (const { rid, catchUpOnly } of rooms()) {
			if (backfillDone.get(rid) || (backfillDone.has(rid) && !catchUpOnly)) continue;
			const state = await backend.getRoomState(rid);
			if (catchUpOnly && state?.lastUpdate === undefined) {
				await backend.setRoomState(rid, { backfillDone: false, ...state, lastUpdate: now() - DELETION_RECORDS_KEPT_MS });
			}
			backfillDone.set(rid, crawler.isBackfillDone(state));
		}
	};

	const markActivity = (rid: string) => activityPending.set(rid, ++activityMarks);

	const refreshRooms = (mark: (rid: string) => void = (rid) => catchUpPending.add(rid)) => {
		const listed = getRooms();
		const present = new Set(listed.map(({ rid }) => rid));
		for (const rid of removedRooms) {
			if (removing.has(rid) && present.has(rid)) continue;
			if (!present.has(rid)) {
				absentAfterRemoval.add(rid);
			} else if (absentAfterRemoval.has(rid) && !purgeFailed.has(rid)) {
				removedRooms.delete(rid);
				absentAfterRemoval.delete(rid);
				skippedRooms.delete(rid);
			}
		}

		for (const { rid, lastActivityAt } of listed) {
			if (removedRooms.has(rid)) continue;
			const seen = seenActivity.get(rid);
			seenActivity.set(rid, lastActivityAt);
			if (seen === undefined || lastActivityAt > seen) mark(rid);
		}
	};

	const pickJob = async (): Promise<Job | undefined> => {
		await loadBackfillStates();
		const active = rooms().filter(({ rid }) => !skippedRooms.has(rid) && !waitingForKey.has(rid));

		const opened = focusOrder.at(0);
		const catchUpOrder = [...active.filter(({ rid }) => rid === opened), ...active.filter(({ rid }) => rid !== opened)];
		for (const { rid } of catchUpOrder) {
			if (!catchUpPending.has(rid)) continue;
			if ((await backend.getRoomState(rid))?.lastUpdate !== undefined) return { kind: 'catch-up', rid };
			catchUpPending.delete(rid);
		}

		const backfill = active.filter(({ rid, catchUpOnly }) => !catchUpOnly && backfillDone.get(rid) === false);

		// A room with no lastUpdate has no backfill page yet: its first page starts now, so it covers the new activity.
		if (!(lastJobFromActivity && backfill.length)) {
			for (const { rid } of active) {
				if (!activityPending.has(rid)) continue;
				if ((await backend.getRoomState(rid))?.lastUpdate !== undefined) return { kind: 'catch-up', rid, fromActivity: true };
				activityPending.delete(rid);
				reconnectCatchUp.delete(rid);
			}
		}

		if (backfill.length) {
			// Opened rooms go first, but they never block the other rooms.
			const focused = focusOrder.find((rid) => backfill.some((room) => room.rid === rid));
			const others = backfill.filter(({ rid }) => !focusOrder.includes(rid));
			if (focused && (openedRoomPagesInARow < OPENED_ROOM_PAGES_PER_TURN || !others.length)) {
				openedRoomPagesInARow++;
				return { kind: 'backfill', rid: focused };
			}
			openedRoomPagesInARow = 0;

			const pool = others.length ? others : backfill;
			let next = pool.find(({ rid }) => !visitedThisPass.has(rid));
			if (!next) {
				visitedThisPass = new Set();
				next = pool[0];
			}
			visitedThisPass.add(next.rid);
			return { kind: 'backfill', rid: next.rid };
		}

		if (catchUpAfterBackfill.size) {
			catchUpAfterBackfill.forEach((rid) => catchUpPending.add(rid));
			catchUpAfterBackfill.clear();
			return pickJob();
		}

		// Only rooms that wait for their key are left. The key may never come, so their pages are indexed as they are.
		const waiting = rooms().find(({ rid }) => waitingForKey.has(rid) && !skippedRooms.has(rid));
		if (waiting) {
			waitingForKey.delete(waiting.rid);
			noKeyWait.add(waiting.rid);
			const kind = catchUpPending.has(waiting.rid) ? 'catch-up' : 'backfill';
			return { kind, rid: waiting.rid, waitForKey: false };
		}

		return undefined;
	};

	const runJob = async ({ kind, rid, waitForKey: jobWaitsForKey = true, fromActivity = false }: Job) => {
		// A job picked before `removeRoom` must not index the removed room again.
		if (removedRooms.has(rid)) return;
		lastJobFromActivity = fromActivity;
		const options = { waitForKey: jobWaitsForKey && !noKeyWait.has(rid) };
		if (kind === 'catch-up' && !catchUpMarks.has(rid)) catchUpMarks.set(rid, activityPending.get(rid));
		const result = kind === 'catch-up' ? await crawler.catchUpRoomPage(rid, options) : await crawler.backfillRoomPage(rid, options);
		indexed += result.indexed;
		// A key that arrived while the page ran is retried at once, so the room does not wait for it.
		if (result.waitingForKey && !keyArrived.has(rid)) waitingForKey.add(rid);
		if (kind === 'catch-up') {
			if (result.done) {
				catchUpPending.delete(rid);
				const activityMark = catchUpMarks.get(rid);
				catchUpMarks.delete(rid);
				if (activityMark !== undefined && activityPending.get(rid) === activityMark) {
					activityPending.delete(rid);
					reconnectCatchUp.delete(rid);
				}
			}
			return result.rateLimit;
		}

		if (result.done) {
			backfillDone.set(rid, true);
			catchUpAfterBackfill.add(rid);
		}
		return result.rateLimit;
	};

	const removeRoomWhenIdle = async (rid: string, options?: { absent?: boolean }) => {
		removing.add(rid);
		try {
			await inFlight;
			await removeRoom(rid, options);
		} finally {
			removing.delete(rid);
		}
	};

	const removeRoom = async (rid: string, { absent = false }: { absent?: boolean } = {}) => {
		removedRooms.add(rid);
		catchUpPending.delete(rid);
		catchUpAfterBackfill.delete(rid);
		backfillDone.delete(rid);
		waitingForKey.delete(rid);
		noKeyWait.delete(rid);
		seenActivity.delete(rid);
		activityPending.delete(rid);
		reconnectCatchUp.delete(rid);
		catchUpMarks.delete(rid);
		focusOrder = focusOrder.filter((focused) => focused !== rid);
		// The user left the room: the next refresh that lists it again sees that the user joined it again.
		if (absent || !getRooms().some((room) => room.rid === rid)) absentAfterRemoval.add(rid);
		crawler.forgetRoom(rid);
		await purge(rid);
	};

	/** Removes the rows of a removed room. One removal runs per room, and a failed one is tried again at each turn. */
	const purge = (rid: string): Promise<void> => {
		const running =
			purging.get(rid) ??
			backend
				.removeRoom(rid)
				.then(
					() => {
						purgeFailed.delete(rid);
					},
					(error) => {
						purgeFailed.add(rid);
						onError(error);
					},
				)
				.finally(() => purging.delete(rid));
		purging.set(rid, running);
		return running;
	};

	/** Returns how long to wait before the next request. */
	const attempt = async (run: number, job: Job): Promise<number> => {
		try {
			const rateLimit = await track(job.rid, runJob(job));
			consecutiveFailures = 0;
			jobAttempts = 0;
			publish();
			return pauseAfter(rateLimit);
		} catch (error) {
			waitingForReset = false;
			const failure = await classify(error, now());
			if (failure.kind === 'retry' && (!failure.limited || jobAttempts + 1 < MAX_ATTEMPTS_WITHOUT_STATUS)) {
				consecutiveFailures++;
				jobAttempts++;
				retryJob = job;
				setStatus(run, 'backing-off');
				return backoffDelay(failure.retryAfterMs);
			}

			jobAttempts = 0;
			if (failure.kind === 'index-full') {
				// Every other room would fail the same way: the run stops until the next start.
				onError(error);
				halt();
				haltedFull = true;
				return 0;
			}
			if (failure.kind === 'room-gone') {
				await removeRoomWhenIdle(job.rid);
			} else {
				onError(error);
				skippedRooms.add(job.rid);
			}
			publish();
			return pauseMs;
		}
	};

	const indexRoomsWithNewKeys = async () => {
		for (const rid of [...keyArrived]) {
			keyArrived.delete(rid);
			if (removedRooms.has(rid)) continue;
			try {
				const result = await track(rid, crawler.retryPendingDecrypt(rid));
				indexed += result.indexed;
				if (result.readAgain) {
					// The saved state decides again whether the backfill is done.
					backfillDone.delete(rid);
					catchUpPending.add(rid);
				}
			} catch (error) {
				onError(error);
			}
			publish();
		}
	};

	const nextJob = async (): Promise<Job | undefined> => {
		const job = retryJob;
		retryJob = undefined;
		if (job && !removedRooms.has(job.rid)) return job;
		jobAttempts = 0;
		return pickJob();
	};

	const runLoop = async (run: number) => {
		while (run === generation) {
			const wakesBefore = wakes;
			try {
				if (purgeFailed.size) {
					for (const rid of [...purgeFailed]) await purge(rid);
					// A room that was chosen again meanwhile is indexed once its old rows are gone.
					refreshRooms(markActivity);
				}
				await indexRoomsWithNewKeys();
				if (run !== generation) return;

				const job = await nextJob();
				if (run !== generation) return;

				if (!job) {
					// What woke the loop during its search for a job is not in that search, so the loop looks again.
					const wokenMeanwhile = wakes !== wakesBefore;
					setStatus(run, 'done');
					if (!wokenMeanwhile) await waitForSignal(refreshMs);
					if (run !== generation) return;
					refreshRooms();
					continue;
				}

				setStatus(run, 'indexing');
				const delay = await attempt(run, job);
				if (run !== generation) return;
				// The wait for a rate-limit reset is neither cut nor repeated for owed pauses.
				const paced = consecutiveFailures === 0 && !waitingForReset;
				const canSkip = paced && owedPauses < MAX_OWED_PAUSES;
				const opened = focusOrder.at(0);
				if (canSkip && opened !== undefined && catchUpPending.has(opened)) {
					owedPauses++;
					continue;
				}
				pauseCanBeCut = canSkip;
				pauseCut = false;
				await sleep(paced ? delay * (1 + owedPauses) : delay);
				pauseCanBeCut = false;
				if (pauseCut) owedPauses++;
				else if (paced) owedPauses = 0;
			} catch (error) {
				onError(error);
				consecutiveFailures++;
				if (run !== generation) return;
				setStatus(run, 'backing-off');
				await sleep(backoffDelay());
			}
		}
	};

	const halt = () => {
		started = false;
		generation++;
		retryJob = undefined;
		cancelSleep?.();
		wake();
		status = 'stopped';
		publish();
	};

	const requestCatchUp = (rids?: string[]) => {
		const listed = rooms().map(({ rid }) => rid);
		for (const rid of rids ? listed.filter((listedRid) => rids.includes(listedRid)) : listed) catchUpPending.add(rid);
		wake();
	};

	const start = () => {
		if (started) {
			requestCatchUp();
			return;
		}
		started = true;
		haltedFull = false;
		generation++;
		const run = generation;
		indexed = 0;
		backfillDone.clear();
		removedRooms.clear();
		skippedRooms.clear();
		waitingForKey.clear();
		noKeyWait.clear();
		seenActivity.clear();
		absentAfterRemoval.clear();
		// These rooms are indexed only after their old rows are gone: the removal would take the new rows too.
		for (const rid of unremovedRooms()) {
			removedRooms.add(rid);
			absentAfterRemoval.add(rid);
		}
		activityPending.clear();
		reconnectCatchUp.clear();
		lastJobFromActivity = false;
		visitedThisPass = new Set();
		focusOrder = [];
		openedRoomPagesInARow = 0;
		refreshRooms();
		loop = loop.then(() => runLoop(run));
	};

	return {
		start,

		stop() {
			haltedFull = false;
			const stopped = loop.then(() => lastRequestRoom);
			if (!started) return stopped;
			halt();
			return stopped;
		},

		requestCatchUp,

		requestCatchUpBetweenBackfill(rids) {
			if (!started) return;
			if (!rids) skippedRooms.clear();
			for (const { rid } of rooms()) {
				if (rids && !rids.includes(rid)) continue;
				skippedRooms.delete(rid);
				activityPending.set(rid, ++activityMarks);
				reconnectCatchUp.add(rid);
			}
			wake();
		},

		resumeAfterFull() {
			if (haltedFull) start();
		},

		noteRoomActivity() {
			if (!started) return;
			refreshRooms(markActivity);
			if (activityPending.size) wake();
		},

		focusRoom(rid) {
			if (!started) return;
			focusOrder = [rid, ...focusOrder.filter((focused) => focused !== rid)];
			if (pauseCanBeCut && catchUpPending.has(rid)) {
				pauseCut = true;
				cancelSleep?.();
			}
			wake();
		},

		retryPendingDecrypt(rid) {
			keyArrived.add(rid);
			waitingForKey.delete(rid);
			wake();
		},

		addPendingDecrypt(message) {
			// Before the first start the runtime can still be emptying an out-of-date index: the message waits for its key too.
			if ((!started && generation > 0) || removedRooms.has(message.rid)) return;
			crawler.addPendingDecrypt(message);
			publish();
		},

		async removeRoom(rid, options) {
			removedRooms.add(rid);
			// The user can join the room again while the removal waits for the request in flight.
			if (!getRooms().some((room) => room.rid === rid)) absentAfterRemoval.add(rid);
			keyArrived.delete(rid);
			if (retryJob?.rid === rid) retryJob = undefined;
			await removeRoomWhenIdle(rid, options);
			// The room can be listed again while its rows went: it does not wait for the next refresh.
			if (started) {
				refreshRooms();
				wake();
			}
			publish();
		},

		getProgress: () => progress,

		getRoomBackfill(rid) {
			if (backfillDone.get(rid)) return 'finished';
			return skippedRooms.has(rid) ? 'skipped' : 'pending';
		},

		isCaughtUp: () => !rooms().some(({ rid }) => !skippedRooms.has(rid) && (catchUpPending.has(rid) || reconnectCatchUp.has(rid))),

		getUnremovedRooms: () => [...unremovedRooms()],

		getSkippedRooms: () => {
			const unremoved = unremovedRooms();
			return [...rooms().filter(({ rid }) => skippedRooms.has(rid)), ...getRooms().filter(({ rid }) => unremoved.has(rid))].map(
				({ rid }) => rid,
			);
		},

		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
};
