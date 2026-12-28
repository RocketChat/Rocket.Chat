import type { IMessage, Serialized } from '@rocket.chat/core-typings';
import type { E2EESearchRoomState, E2EESearchSettings, ISearchIndexBackend } from '@rocket.chat/desktop-api';
import type { E2EESearchRoomBackfill } from '@rocket.chat/ui-contexts';

import { mapMessageFromApi } from '../utils/mapMessageFromApi';
import { createSearchIndexCrawler, DEFAULT_PAGE_SIZE } from './searchIndexCrawler';
import type { SearchIndexCrawler, SyncMessagesPage, SyncMessagesParams, SyncMessagesRateLimit } from './searchIndexCrawler';
import { createSearchIndexScheduler, DEFAULT_BACKOFF_BASE_MS, DEFAULT_BACKOFF_MAX_MS, DEFAULT_PAUSE_MS } from './searchIndexScheduler';
import type { SearchIndexProgress, SearchIndexRoom, SearchIndexScheduler } from './searchIndexScheduler';
import type { SearchIndexSession } from './searchIndexSession';
import type { SearchIndexWriter } from './searchIndexWriter';

type Credentials = { 'X-User-Id': string; 'X-Auth-Token': string };

type SyncMessagesFetcherOptions = {
	/** The server URL without the trailing slash. */
	baseUrl: string;
	getCredentials: () => Credentials | undefined;
	fetch?: typeof fetch;
};

type SyncMessagesBody = {
	result: {
		updated: Serialized<IMessage>[];
		deleted: { _id: string; _deletedAt: string }[];
		cursor?: { next: string | null; previous: string | null };
	};
};

/** A header as a number, or `NaN` when it is missing or empty: `Number('')` would read as 0. */
const numberHeader = (headers: Headers, name: string): number => {
	const value = headers.get(name)?.trim();
	return value ? Number(value) : Number.NaN;
};

/** The rate limit that the server reports for the route, when all three headers are numbers. */
const rateLimitOf = (headers: Headers): SyncMessagesRateLimit | undefined => {
	const limit = numberHeader(headers, 'X-RateLimit-Limit');
	const remaining = numberHeader(headers, 'X-RateLimit-Remaining');
	const resetAt = numberHeader(headers, 'X-RateLimit-Reset');
	if (![limit, remaining, resetAt].every(Number.isFinite) || limit <= 0) return undefined;
	return { limit, remaining, resetAt };
};

/** A request that the server does not answer, body included, within this time fails, so it does not hold the crawler. */
export const SYNC_MESSAGES_TIMEOUT_MS = 60_000;

/** Calls `chat.syncMessages` for the crawler. A failed call rejects with the `Response`, so the scheduler can read its headers. */
export const createSyncMessagesFetcher =
	({ baseUrl, getCredentials, fetch: fetchFn = (...args) => fetch(...args) }: SyncMessagesFetcherOptions) =>
	async (params: SyncMessagesParams): Promise<SyncMessagesPage> => {
		const credentials = getCredentials();
		// The login is not back yet (a reconnect): the scheduler waits and tries again, as after an expired login.
		if (!credentials) throw Object.assign(new Error('No credentials for chat.syncMessages'), { status: 401 });

		const query = new URLSearchParams();
		for (const [key, value] of Object.entries(params)) {
			if (value !== undefined) query.set(key, String(value));
		}

		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), SYNC_MESSAGES_TIMEOUT_MS);
		let response: Response | undefined;
		try {
			response = await fetchFn(`${baseUrl}/api/v1/chat.syncMessages?${query}`, {
				method: 'GET',
				headers: { ...credentials },
				signal: controller.signal,
			});
			// oxlint-disable-next-line typescript/only-throw-error -- the scheduler reads the rate-limit headers of the failed Response
			if (!response.ok) throw response;

			const { result } = (await response.json()) as SyncMessagesBody;
			const rateLimit = rateLimitOf(response.headers);
			return {
				updated: result.updated.map((message) => mapMessageFromApi(message)),
				deleted: result.deleted,
				...(result.cursor && { cursor: result.cursor }),
				...(rateLimit && { rateLimit }),
			};
		} catch (error) {
			// The same status as a request timeout of the server, so the scheduler tries again and skips no room.
			if (controller.signal.aborted) throw Object.assign(new Error('No answer from chat.syncMessages in time'), { status: 408 });
			throw error;
		} finally {
			// The time limit goes on for the body of a failed answer, which the scheduler reads.
			if (!response || response.ok) clearTimeout(timer);
		}
	};

type RoomLike = { rid: string; encrypted?: boolean; lm?: Date | string; lastMessage?: { ts?: Date | string }; ts?: Date | string };

const timeOf = (value: Date | string | undefined): number => (value === undefined ? 0 : new Date(value).getTime() || 0);

/**
 * The encrypted rooms of the user, with the time of their last message, for the crawler. A `retained` room whose encryption
 * was turned off stays for its catch-up only, so a message deleted in it leaves the index.
 */
export const toSearchIndexRooms = (subscriptions: Iterable<RoomLike>, retained: ReadonlySet<string> = new Set()): SearchIndexRoom[] =>
	[...subscriptions]
		.filter((sub) => sub.encrypted === true || retained.has(sub.rid))
		.map((sub) => ({
			rid: sub.rid,
			lastActivityAt: timeOf(sub.lm ?? sub.lastMessage?.ts ?? sub.ts),
			...(sub.encrypted !== true && { catchUpOnly: true as const }),
		}));

const AVERAGE_MONTH_MS = (365.25 / 12) * 24 * 60 * 60 * 1000;

/**
 * The backfill depth for the user's preference in months, at least 1 month: the first history page of a room rebuilds the
 * rows that were indexed live before it, so that none of them stays after its message was deleted.
 */
export const backfillMonthsToMaxAgeMs = (months: number | undefined): number =>
	(typeof months === 'number' && Number.isFinite(months) && months > 1 ? months : 1) * AVERAGE_MONTH_MS;

/** The pacing and the limits of the crawler. */
export type SearchIndexTuning = {
	/** The wait between two requests. */
	pauseMs?: number;
	/** Messages per `chat.syncMessages` page. */
	pageSize?: number;
	/** The backfill of a room stops after this many messages. `undefined` sets no limit. */
	maxBackfillMessagesPerRoom?: number;
	/** The first wait after a rate limit or a server error. */
	backoffBaseMs?: number;
	/** The longest wait after rate limits or server errors. */
	backoffMaxMs?: number;
};

const MIN_PAUSE_SECONDS = 1;
const MIN_BACKOFF_SECONDS = 1;
const MIN_PAGE_SIZE = 10;
/** The server's default `API_Upper_Count_Limit`. That setting is not public, so the client cannot read the value of a server. */
const MAX_PAGE_SIZE = 100;
/** `setTimeout` runs a longer delay (more than 2^31 - 1 ms) at once, so a larger admin value is cut to this. */
const MAX_TIMER_SECONDS = Math.floor((2 ** 31 - 1) / 1000);

const toTimerMs = (seconds: number, minSeconds: number): number => Math.min(MAX_TIMER_SECONDS, Math.max(minSeconds, seconds)) * 1000;

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * The crawler tuning for the user's preferences, each value clamped to a safe range. An invalid value gives the default.
 */
export const searchIndexTuningFromPreferences = (
	preferences: Partial<
		Pick<E2EESearchSettings, 'pauseSeconds' | 'pageSize' | 'maxMessagesPerRoom' | 'backoffMinSeconds' | 'backoffMaxSeconds'>
	>,
): SearchIndexTuning => {
	const {
		pauseSeconds: pause,
		pageSize,
		maxMessagesPerRoom: maxPerRoom,
		backoffMinSeconds: backoffMin,
		backoffMaxSeconds: backoffMax,
	} = preferences;

	const backoffBaseMs = isFiniteNumber(backoffMin) ? toTimerMs(backoffMin, MIN_BACKOFF_SECONDS) : DEFAULT_BACKOFF_BASE_MS;
	return {
		pauseMs: isFiniteNumber(pause) ? toTimerMs(pause, MIN_PAUSE_SECONDS) : DEFAULT_PAUSE_MS,
		pageSize: isFiniteNumber(pageSize) ? Math.min(MAX_PAGE_SIZE, Math.max(MIN_PAGE_SIZE, Math.round(pageSize))) : DEFAULT_PAGE_SIZE,
		maxBackfillMessagesPerRoom: isFiniteNumber(maxPerRoom) && maxPerRoom >= 1 ? Math.floor(maxPerRoom) : undefined,
		backoffBaseMs,
		backoffMaxMs: Math.max(backoffBaseMs, isFiniteNumber(backoffMax) ? toTimerMs(backoffMax, 0) : DEFAULT_BACKOFF_MAX_MS),
	};
};

export type SearchIndexSyncTime = {
	read(): number | undefined;
	write(at: number): void;
	/** The own catch-up time of each room that an error skipped, or that was caught up only after its deletion records expired. */
	readRooms(): Record<string, number>;
	/** Returns false when the times were not saved. */
	writeRooms(rooms: Record<string, number>): boolean;
};

/** The server keeps deletion records (`rocketchat__trash`) for 30 days. Some days of margin cover a client clock that is wrong. */
export const DELETION_RECORDS_KEPT_MS = 30 * 24 * 60 * 60 * 1000;
export const REINDEX_AFTER_MS = DELETION_RECORDS_KEPT_MS - 5 * 24 * 60 * 60 * 1000;
/** How often a connected index that is caught up saves the time again. */
const CONNECTED_SYNC_INTERVAL_MS = 60 * 60 * 1000;

type SearchIndexRuntimeOptions = {
	session: Pick<SearchIndexSession, 'getActiveBackend' | 'subscribe'>;
	writer: Pick<SearchIndexWriter, 'remove' | 'flush'>;
	syncMessages: (params: SyncMessagesParams) => Promise<SyncMessagesPage>;
	/** Decrypts the message and queues it for the writer. */
	decryptMessage: (message: IMessage) => Promise<IMessage>;
	/** Whether a room has its current key. */
	hasRoomKey?: (rid: string) => Promise<boolean>;
	getRooms: () => SearchIndexRoom[];
	/** The rooms that the index keeps. When the index opens, the rows of every other room are removed. */
	getSubscribedRids?: () => ReadonlySet<string>;
	/** Resolves when the subscription list is loaded, so an empty list at startup does not remove every room. */
	whenRoomsReady?: () => Promise<void>;
	/** The depth limit of the backfill, read each time the index opens and each time the scheduler restarts. `undefined` indexes the whole history. */
	getMaxAgeMs?: () => number | undefined;
	/** The pacing and the limits of the crawler, read each time the index opens and each time the scheduler restarts. A missing value gives the default. */
	getTuning?: () => SearchIndexTuning;
	onError?: (error: unknown) => void;
	/** The time of the last full catch-up. An old or unknown time makes the next open index the rooms again. */
	syncTime?: SearchIndexSyncTime;
	/** Whether every indexed room got its deletes live since `onCatchUpStart`. Only then does connected time count as caught up. */
	deletesAreLive?: () => boolean;
	/** A catch-up of every room starts, which also reads the deletes that were missed before it. */
	onCatchUpStart?: () => void;
	now?: () => number;
	/** Builds the crawler and its scheduler for an open index. Specs replace it. */
	createScheduler?: (backend: ISearchIndexBackend) => SearchIndexScheduler;
};

export type SearchIndexRuntime = {
	/** The scheduler of the open index, or `undefined` while no index is open. */
	getScheduler(): SearchIndexScheduler | undefined;
	/** The open index, or `undefined` while it can still find deleted messages: an out-of-date index that is not emptied yet. */
	getSearchableBackend(): ISearchIndexBackend | undefined;
	/** The indexing progress of the open index, or `undefined` while no index is open. */
	getProgress(): SearchIndexProgress | undefined;
	/** What the current run does with the history of the room: `pending` while no index is open. */
	getRoomBackfill(rid: string): E2EESearchRoomBackfill;
	/** Calls the listener each time `getProgress` changes. Returns the function that removes it. */
	subscribe(listener: () => void): () => void;
	/** Catches up every room, after the connection to the server came back. */
	onReconnect(): void;
	/** Saves the time up to which the index is caught up, after the connection to the server dropped. */
	onDisconnect(): void;
	/**
	 * Catches up the room when the index did not remove messages that were deleted live or lost their files: the catch-up
	 * reads that change again.
	 */
	followLiveDelete(rid: string, removal: Promise<void>): Promise<void>;
	/** Catches up the room before the next backfill page, and moves its backfill first. */
	requestRoomCatchUp(rid: string): void;
	/** Catches up the rooms whose activity moved, after the user's subscriptions changed. */
	onRoomsChanged(): void;
	/** Reads the room list again after the desktop settings changed, and starts a run that a full index stopped. */
	onSettingsChanged(): void;
	/** Moves the room's backfill first, and catches up the room when its stream was not live. */
	onRoomOpened(rid: string): void;
	/** The client closed the room stream. The next open of the room catches it up again. */
	onRoomClosed(rid: string): void;
	/** Indexes the messages that waited for the room key, after the key arrived. */
	onRoomKeyReady(rid: string): void;
	/** Keeps a live message that failed to decrypt (room key missing), so `onRoomKeyReady` indexes it. Pass the encrypted message. */
	onDecryptFailed(message: IMessage): void;
	/** Starts the crawler of the open index again with the current tuning and backfill depth, after the user changed them. */
	restartScheduler(): void;
	/** Removes the rows of a room whose subscription was removed (the user left the room or was removed from it). */
	onRoomRemoved(rid: string): Promise<void>;
	/** Resolves when the removal of the left rooms after the last open, and a restart of the scheduler, are done. Specs use it. */
	whenSettled(): Promise<void>;
	dispose(): void;
};

/** Runs the search index crawler while the session has an index open, with a new scheduler for each open. */
export const createSearchIndexRuntime = ({
	session,
	writer,
	syncMessages,
	decryptMessage,
	hasRoomKey,
	getRooms,
	getSubscribedRids,
	whenRoomsReady = () => Promise.resolve(),
	getMaxAgeMs = () => undefined,
	getTuning = () => ({}),
	onError = () => undefined,
	syncTime,
	deletesAreLive = () => false,
	onCatchUpStart = () => undefined,
	now = () => Date.now(),
	createScheduler,
}: SearchIndexRuntimeOptions): SearchIndexRuntime => {
	const buildScheduler =
		createScheduler ??
		((backend: ISearchIndexBackend) => {
			const { pauseMs, pageSize, maxBackfillMessagesPerRoom, backoffBaseMs, backoffMaxMs } = getTuning();
			const roomBackend = {
				getRoomState: (rid: string) => backend.getRoomState(rid),
				setRoomState: (rid: string, state: E2EESearchRoomState) => backend.setRoomState(rid, state),
				removeRoom: (rid: string) => removeRoom(backend, rid),
			};
			const crawler: SearchIndexCrawler = createSearchIndexCrawler({
				backend: roomBackend,
				syncMessages,
				decryptMessage,
				hasRoomKey,
				writer,
				maxAgeMs: getMaxAgeMs(),
				pageSize,
				maxBackfillMessagesPerRoom,
				onError,
			});
			return createSearchIndexScheduler({
				crawler,
				backend: roomBackend,
				getRooms,
				pauseMs,
				backoffBaseMs,
				backoffMaxMs,
				onError,
			});
		});

	let backend: ISearchIndexBackend | undefined;
	let scheduler: SearchIndexScheduler | undefined;
	let pruning: Promise<void> = Promise.resolve();
	let unsubscribeScheduler: (() => void) | undefined;
	let unsubscribeIndexEvents: (() => void) | undefined;
	let startedScheduler: SearchIndexScheduler | undefined;
	let restarting: Promise<void> = Promise.resolve();
	/** True when the tuning changed after the scheduler of the open index was built and before it started. */
	let tuningChanged = false;
	/** When the running catch-up of every room started. It becomes the sync time once every room caught up. */
	let catchUpStartedAt: number | undefined;
	/** False while the rooms of an out-of-date index could not be emptied: no catch-up time is saved for it then. */
	let recordsSync = false;
	/** The time of the last catch-up of every room of the open index, or `undefined` when its open emptied it. */
	let syncedAt: number | undefined;
	let searchable = false;
	let connected = true;
	const listeners = new Set<() => void>();

	const notify = () => {
		for (const listener of [...listeners]) listener();
	};

	const setScheduler = (next: SearchIndexScheduler | undefined) => {
		unsubscribeScheduler?.();
		unsubscribeScheduler = undefined;
		catchUpStartedAt = undefined;
		recordsSync = false;
		scheduler = next;
		if (next) {
			unsubscribeScheduler = next.subscribe(() => {
				if (catchUpStartedAt !== undefined && next.getProgress().status !== 'stopped' && next.isCaughtUp()) {
					saveCatchUp(catchUpStartedAt, next.getSkippedRooms());
					catchUpStartedAt = undefined;
				}
				saveConnectedTime(CONNECTED_SYNC_INTERVAL_MS);
				notify();
			});
		}
		notify();
	};

	/**
	 * Saves the time of a catch-up of every room. A room that was not caught up keeps the time of its own last catch-up, so
	 * its deletions are not taken as read: the next open or reconnect after its deletion records expired empties it. A room
	 * caught up only after they expired keeps that time too.
	 */
	const saveCatchUp = (at: number, skipped: string[]) => {
		if (!syncTime) return;
		const listed = new Set(getRooms().map(({ rid }) => rid));
		const rooms = Object.fromEntries(
			Object.entries(syncTime.readRooms()).filter(([rid, savedAt]) => !listed.has(rid) || skipped.includes(rid) || !isRecent(savedAt)),
		);
		for (const rid of skipped) rooms[rid] ??= syncedAt ?? at;
		// Without the times of the skipped rooms, the time of every room is not saved either.
		if (!syncTime.writeRooms(rooms)) return;
		syncTime.write(at);
		syncedAt = at;
	};

	/** While connected and caught up, the delete streams remove deleted messages live: the index is caught up now. */
	const saveConnectedTime = (minIntervalMs: number) => {
		const current = scheduler;
		if (!connected || !recordsSync || catchUpStartedAt !== undefined || !current || !deletesAreLive()) return;
		if (current.getProgress().status === 'stopped' || !current.isCaughtUp()) return;
		if (syncedAt !== undefined && now() - syncedAt < minIntervalMs) return;
		saveCatchUp(now(), current.getSkippedRooms());
	};

	const beginCatchUp = () => {
		catchUpStartedAt = now();
		onCatchUpStart();
	};

	const startScheduler = (built: SearchIndexScheduler, { recordSync }: { recordSync: boolean }) => {
		if (scheduler !== built || !backend) return;
		let started = built;
		if (tuningChanged) {
			tuningChanged = false;
			started = buildScheduler(backend);
			setScheduler(started);
		}
		startedScheduler = started;
		recordsSync = recordSync;
		if (recordSync) beginCatchUp();
		started.start();
	};

	// A time in the future was saved with a clock that was ahead: the real age of the index is unknown.
	const isRecent = (at: number | undefined) => at !== undefined && now() - at >= 0 && now() - at <= REINDEX_AFTER_MS;

	/**
	 * Empties every room of an index too old for the server's deletion records, or only the skipped rooms too old for
	 * them, so a deleted message does not stay searchable.
	 */
	const reindexIfOutOfSync = async (opened: ISearchIndexBackend) => {
		if (!syncTime) return;
		syncedAt = syncTime.read();
		if (isRecent(syncedAt)) {
			for (const [rid, at] of Object.entries(syncTime.readRooms())) {
				if (backend !== opened) return;
				if (isRecent(at)) continue;
				await opened.removeRoom(rid);
				// The next user can be logged in now, and the saved times are theirs.
				if (backend !== opened) return;
				// The user can remove another room meanwhile, which clears its time.
				syncTime.writeRooms({ ...syncTime.readRooms(), [rid]: now() });
			}
			return;
		}

		syncedAt = undefined;
		for (const rid of await opened.listRooms()) {
			if (backend !== opened) return;
			await opened.removeRoom(rid);
		}
		if (backend !== opened) return;
		syncTime.writeRooms({});
	};

	/** Removes the rows of a room, and then its own catch-up time: the room starts over when it is indexed again. */
	const removeRoom = async (opened: ISearchIndexBackend, rid: string) => {
		await opened.removeRoom(rid);
		// The next user can be logged in now, and the saved times are theirs.
		if (!syncTime || backend !== opened) return;
		const rooms = syncTime.readRooms();
		delete rooms[rid];
		syncTime.writeRooms(rooms);
	};

	// Removes the rows of the rooms that the user left while the index was closed: no removal event reached it then.
	const pruneLeftRooms = async (opened: ISearchIndexBackend) => {
		if (!getSubscribedRids) return;

		await whenRoomsReady();
		if (backend !== opened) return;

		for (const rid of await opened.listRooms()) {
			if (backend !== opened) return;
			// The user can join a room again while the rooms before it are removed.
			if (getSubscribedRids().has(rid)) continue;
			await (scheduler ? scheduler.removeRoom(rid) : removeRoom(opened, rid));
		}
	};

	/**
	 * Replaces the running scheduler of the index with a new one. A scheduler that was not started yet is left alone.
	 * `onStopped` returns whether the new scheduler saves its catch-up time, or nothing to keep what the old one did.
	 */
	const replaceStartedScheduler = async (
		opened: ISearchIndexBackend,
		onStopped?: (lastRoom: string | undefined) => Promise<boolean | undefined>,
	) => {
		const stopped = scheduler;
		if (backend !== opened || !stopped || stopped !== startedScheduler) return;

		const recordSync = recordsSync;
		const stopping = stopped.stop();
		setScheduler(undefined);
		const lastRoom = await stopping;
		if (backend !== opened) return;
		const savesSync = await onStopped?.(lastRoom);
		if (backend !== opened) return;

		const created = buildScheduler(opened);
		setScheduler(created);
		startScheduler(created, { recordSync: savesSync ?? recordSync });
		// The new scheduler tries the unfinished removals again. A room chosen again meanwhile is then indexed from the start.
		for (const rid of stopped.getUnremovedRooms()) void scheduler?.removeRoom(rid, { absent: true });
	};

	const isOutOfSync = () => !!syncTime && (!isRecent(syncTime.read()) || Object.values(syncTime.readRooms()).some((at) => !isRecent(at)));

	/** Empties the out-of-date rooms after a disconnect longer than the server keeps its deletion records, then indexes again. */
	const reindexAfterReconnect = (opened: ISearchIndexBackend) =>
		replaceStartedScheduler(opened, async () => {
			try {
				await reindexIfOutOfSync(opened);
			} catch (error) {
				onError(error);
				return false;
			}
			if (backend !== opened) return false;
			searchable = true;
			notify();
			return true;
		});

	/**
	 * Restarts the crawler after the desktop app lost rows of the index. The room of the last request starts over: its page
	 * can have saved its position after the loss. A scheduler that was not started yet starts with a new crawler anyway.
	 */
	const restartAfterLoss = (lost: ISearchIndexBackend) =>
		replaceStartedScheduler(lost, async (lastRoom) => {
			if (!lastRoom) return undefined;
			// No crawler reads that room's position before the room is emptied: the tries go on while the index stays open.
			const { backoffBaseMs = DEFAULT_BACKOFF_BASE_MS, backoffMaxMs = DEFAULT_BACKOFF_MAX_MS } = getTuning();
			for (let delay = backoffBaseMs; backend === lost; delay = Math.min(delay * 2, backoffMaxMs)) {
				try {
					await removeRoom(lost, lastRoom);
					return undefined;
				} catch (error) {
					onError(error);
				}
				await new Promise((resolve) => setTimeout(resolve, delay));
			}
			return undefined;
		});

	const watchIndexEvents = (opened: ISearchIndexBackend) => {
		try {
			unsubscribeIndexEvents = opened.onIndexEvent?.(({ type }) => {
				if (type !== 'lost') return;
				restarting = restarting.then(() => restartAfterLoss(opened)).catch(onError);
			});
		} catch (error) {
			onError(error);
		}
	};

	const sync = () => {
		const next = session.getActiveBackend();
		if (next === backend) return;

		scheduler?.stop();
		setScheduler(undefined);
		unsubscribeIndexEvents?.();
		unsubscribeIndexEvents = undefined;
		backend = next;
		// A restart of the index that closed can wait minutes for its next try: a removal in the new index does not wait for it.
		restarting = Promise.resolve();
		tuningChanged = false;
		searchable = !syncTime;
		if (!next) return;
		watchIndexEvents(next);

		const created = buildScheduler(next);
		setScheduler(created);
		if (!syncTime) {
			startScheduler(created, { recordSync: false });
			pruning = pruneLeftRooms(next).catch(onError);
			return;
		}

		pruning = reindexIfOutOfSync(next).then(
			() => {
				if (backend === next) {
					searchable = true;
					notify();
				}
				startScheduler(created, { recordSync: true });
				return pruneLeftRooms(next).catch(onError);
			},
			(error) => {
				onError(error);
				// The rooms were not emptied: the index runs, but no catch-up time is saved, so the next reconnect or open tries again.
				startScheduler(created, { recordSync: false });
				return pruneLeftRooms(next).catch(onError);
			},
		);
	};

	const unsubscribe = session.subscribe(sync);
	sync();

	// The rooms whose stream sends their edits and deletes live.
	const liveRooms = new Set<string>();

	return {
		getScheduler: () => scheduler,
		getSearchableBackend: () => (searchable ? backend : undefined),
		getProgress: () => scheduler?.getProgress(),
		getRoomBackfill: (rid) => scheduler?.getRoomBackfill(rid) ?? 'pending',
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		whenSettled: () => Promise.all([pruning, restarting]).then(() => undefined),
		onReconnect: () => {
			connected = true;
			if (!scheduler) return;
			const opened = backend;
			if (opened && scheduler === startedScheduler && isOutOfSync()) {
				// The index can still find deleted messages, and the request in flight can take a while to end.
				searchable = false;
				notify();
				restarting = restarting.then(() => reindexAfterReconnect(opened)).catch(onError);
				return;
			}
			if (recordsSync && catchUpStartedAt === undefined) beginCatchUp();
			scheduler.requestCatchUpBetweenBackfill();
		},
		onDisconnect: () => {
			saveConnectedTime(0);
			connected = false;
		},
		followLiveDelete: (rid, removal) => removal.catch(() => scheduler?.requestCatchUpBetweenBackfill([rid])),
		requestRoomCatchUp(rid) {
			scheduler?.resumeAfterFull();
			scheduler?.requestCatchUp([rid]);
			scheduler?.focusRoom(rid);
		},
		onRoomsChanged: () => scheduler?.noteRoomActivity(),
		onSettingsChanged: () => {
			scheduler?.resumeAfterFull();
			scheduler?.noteRoomActivity();
		},
		onRoomOpened(rid) {
			scheduler?.focusRoom(rid);
			if (liveRooms.has(rid)) return;
			liveRooms.add(rid);
			scheduler?.requestCatchUp([rid]);
		},
		onRoomClosed(rid) {
			liveRooms.delete(rid);
		},
		onRoomKeyReady: (rid) => scheduler?.retryPendingDecrypt(rid),
		onDecryptFailed: (message) => scheduler?.addPendingDecrypt(message),
		restartScheduler() {
			const opened = backend;
			if (!opened || !scheduler) return;
			// The scheduler that waits for its start is replaced when it starts.
			if (scheduler !== startedScheduler) {
				tuningChanged = true;
				return;
			}
			restarting = restarting.then(() => replaceStartedScheduler(opened)).catch(onError);
		},
		async onRoomRemoved(rid) {
			const current = backend;
			if (!current) return;
			// The user can choose the room again while its rows go: then its history is indexed again.
			const absent = !getRooms().some((room) => room.rid === rid);

			// Sends the queued documents first, so the remove also takes the ones of this room.
			await writer.flush();
			// A restart of the scheduler waits for the request in flight: a page of the room must not land after the remove.
			await restarting;
			// The index closed or another one opened meanwhile: this removal was for the index that closed.
			if (backend !== current) return;
			try {
				await (scheduler ? scheduler.removeRoom(rid, { absent }) : removeRoom(current, rid));
			} catch (error) {
				onError(error);
			}
		},
		dispose() {
			unsubscribe();
			unsubscribeIndexEvents?.();
			unsubscribeIndexEvents = undefined;
			scheduler?.stop();
			setScheduler(undefined);
			backend = undefined;
		},
	};
};
