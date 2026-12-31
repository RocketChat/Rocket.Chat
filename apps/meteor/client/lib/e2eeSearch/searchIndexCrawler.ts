import { isE2EEMessage } from '@rocket.chat/core-typings';
import type { IMessage } from '@rocket.chat/core-typings';
import type { E2EESearchRoomState, ISearchIndexBackend } from '@rocket.chat/desktop-api';

import type { SearchIndexWriter } from './searchIndexWriter';
import { isDecryptFailed, isDeletionPlaceholder } from './toSearchDoc';

/** Always one paging cursor: a call with `lastUpdate` and no cursor returns every changed message at once. */
export type SyncMessagesParams = { roomId: string; type: 'UPDATED' | 'DELETED'; count: number } & (
	| { next: string; previous?: never }
	| { previous: string; next?: never }
);

/** The `X-RateLimit-*` headers of a request: the calls of the window, the calls left, and the server time of its reset (ms). */
export type SyncMessagesRateLimit = { limit: number; remaining: number; resetAt: number };

/** A `chat.syncMessages` result, with the messages already mapped from the API shape (dates as `Date`). */
export type SyncMessagesPage = {
	updated: IMessage[];
	deleted: { _id: string; _deletedAt: string | Date }[];
	cursor?: { next: string | null; previous: string | null };
	/** Missing when the server sent no usable rate-limit headers. */
	rateLimit?: SyncMessagesRateLimit;
};

type SearchIndexCrawlerOptions = {
	backend: Pick<ISearchIndexBackend, 'getRoomState' | 'setRoomState' | 'removeRoom'>;
	syncMessages: (params: SyncMessagesParams) => Promise<SyncMessagesPage>;
	/** Decrypts the message and queues it for the writer. */
	decryptMessage: (message: IMessage) => Promise<IMessage>;
	writer: Pick<SearchIndexWriter, 'remove' | 'flush'>;
	now?: () => number;
	pageSize?: number;
	/** The backfill indexes no message sent before this age. */
	maxAgeMs?: number;
	/** The backfill of a room stops after this many messages. The count is saved with the backfill cursor. */
	maxBackfillMessagesPerRoom?: number;
	/** The most messages that the crawler keeps pending, across rooms. A new one past the limit drops the oldest. */
	maxPending?: number;
	/** Whether the room has its current key: a message that still fails then needs an old key that does not come back. */
	hasRoomKey?: (rid: string) => Promise<boolean>;
	/** Reports a message that cannot be decrypted at all. */
	onError?: (error: unknown) => void;
};

const DEFAULT_MAX_PENDING = 5000;

/** Messages per `chat.syncMessages` page when no page size is set. */
export const DEFAULT_PAGE_SIZE = 100;

/** With `waitForKey`, a page that failed to decrypt keeps the checkpoint and reports `waitingForKey`. */
type PageOptions = { waitForKey?: boolean };

export type SearchIndexCrawler = {
	/** Indexes the next older page of the room and saves the cursor, so a restart continues from there. */
	backfillRoomPage(
		rid: string,
		options?: PageOptions,
	): Promise<{ done: boolean; indexed: number; waitingForKey?: true; rateLimit?: SyncMessagesRateLimit }>;
	/**
	 * Applies the next page of the changes since the room's `lastUpdate`. `lastUpdate` moves only after the last page, so
	 * an interrupted catch-up starts again from it.
	 */
	catchUpRoomPage(
		rid: string,
		options?: PageOptions,
	): Promise<{ done: boolean; indexed: number; removed: number; waitingForKey?: true; rateLimit?: SyncMessagesRateLimit }>;
	/**
	 * Decrypts the pending messages of the room again, after its room key arrived. `readAgain` means that the limit of pending
	 * messages dropped some of the room: the progress past them is not saved, so the room needs its backfill and catch-up again.
	 */
	retryPendingDecrypt(rid: string): Promise<{ indexed: number; readAgain?: true }>;
	/** Keeps a live message that failed to decrypt for the retry of its room. Pass the encrypted message. */
	addPendingDecrypt(message: IMessage): void;
	getPendingDecrypt(rid: string): IMessage[];
	/** Counts the pending messages of the given rooms in one pass over all of them. */
	countPendingDecrypt(rids: ReadonlySet<string>): number;
	/** Whether the backfill of the room is done. A room that a smaller depth or message limit stopped reads its history again. */
	isBackfillDone(state: E2EESearchRoomState | undefined): boolean;
	/** Drops what the crawler holds in memory for the room, after the room left the index. */
	forgetRoom(rid: string): void;
};

type CatchUp = { type: 'UPDATED' | 'DELETED'; from: number; cursor: string; newestUpdate: number; keepsPending?: boolean };

// A compound cursor `<ms>_<_id>`. An older server reads only the leading `<ms>`.
const COMPOUND_CURSOR_SEPARATOR = '_';

/** A `previous` cursor before the messages of `ms`: no `_id` sorts before the empty one. */
const previousCursorAt = (ms: number | string): string => `${ms}${COMPOUND_CURSOR_SEPARATOR}`;

/** A `next` cursor at the start of `ms`: a message can be written in that millisecond after the read that set it. */
const nextCursorFrom = (ms: number): string => `${ms}${COMPOUND_CURSOR_SEPARATOR}`;

/** A saved backfill cursor from before compound cursors is a bare `<ms>` (or a number). `<ms>_` excludes the same messages. */
const toCompoundPreviousCursor = (cursor: string | number): string => {
	const saved = `${cursor}`;
	return saved.includes(COMPOUND_CURSOR_SEPARATOR) ? saved : previousCursorAt(saved);
};

const updatedAtOf = (message: IMessage): number => new Date(message._updatedAt).getTime();

type RoomLimit = Pick<E2EESearchRoomState, 'limitedSince' | 'limitedBy'>;

/**
 * The time since which every message of the room is indexed, and the limit that stopped it, when the depth or the message
 * limit ended its backfill before the first message of the room. A message is never sent after its last update.
 */
const roomLimitOf = (stop: {
	reachedDepth: boolean;
	oldestSendTime: number | undefined;
	maxAgeMs: number | undefined;
	reachedLimit: boolean;
	hasOlderPage: boolean;
	oldest: number | undefined;
	maxMessages: number | undefined;
}): RoomLimit => {
	if (stop.reachedDepth && stop.oldestSendTime !== undefined && stop.maxAgeMs !== undefined)
		return { limitedSince: stop.oldestSendTime, limitedBy: { maxAgeMs: stop.maxAgeMs } };
	if (stop.reachedLimit && stop.hasOlderPage && stop.oldest !== undefined && stop.maxMessages !== undefined)
		return { limitedSince: stop.oldest, limitedBy: { maxMessages: stop.maxMessages } };
	return {};
};

/**
 * Indexes the history of encrypted rooms that the client did not see live, page by page. The room state is saved only
 * after the page is decrypted and flushed: an interrupted page is fetched again, never skipped.
 */
export const createSearchIndexCrawler = ({
	backend,
	syncMessages,
	decryptMessage,
	writer,
	now = Date.now,
	pageSize = DEFAULT_PAGE_SIZE,
	maxAgeMs,
	maxBackfillMessagesPerRoom,
	maxPending = DEFAULT_MAX_PENDING,
	hasRoomKey = async () => false,
	onError = () => undefined,
}: SearchIndexCrawlerOptions): SearchIndexCrawler => {
	// One map for all rooms: its insertion order is the age order that the cap drops from.
	const pendingDecrypt = new Map<string, IMessage>();
	const catchUps = new Map<string, CatchUp>();
	const backfilled = new Map<string, number>();
	// Progress past messages that went pending without waiting for their key stays in memory, so a restart reads them again.
	// `counted` is the backfill count at the saved cursor, for a backfill that reads the room again from there.
	const unsavedBackfill = new Map<string, { cursor?: string; done: boolean; counted: number; limit: RoomLimit }>();
	const unsavedLastUpdate = new Map<string, number>();
	/** Rooms with pending messages that the cap dropped: only a new read from the saved progress indexes them. */
	const droppedPending = new Set<string>();

	const keepPending = (message: IMessage) => {
		pendingDecrypt.set(message._id, message);
		for (const [oldest, { rid }] of pendingDecrypt) {
			if (pendingDecrypt.size <= maxPending) break;
			pendingDecrypt.delete(oldest);
			droppedPending.add(rid);
		}
	};

	const pendingOf = (rid: string): IMessage[] => [...pendingDecrypt.values()].filter((message) => message.rid === rid);

	const oldestSendTimeAt = (time: number): number | undefined => (maxAgeMs === undefined ? undefined : time - maxAgeMs);

	const isInDepth = (message: IMessage, oldestSendTime: number | undefined) =>
		oldestSendTime === undefined || new Date(message.ts).getTime() >= oldestSendTime;

	/**
	 * Decrypts the messages, so the client indexes them. `indexed` counts only the messages that `counts` accepts. `kept`
	 * counts the encrypted messages that are indexed now or wait for their room key: the per-room message limit counts them.
	 */
	const decryptAll = async (
		messages: IMessage[],
		counts: (message: IMessage) => boolean = () => true,
	): Promise<{ indexed: number; kept: number; noneDecrypted: boolean; someFailed: boolean }> => {
		let indexed = 0;
		let encrypted = 0;
		let failed = 0;
		const decryptedMessages: IMessage[] = [];
		for (const message of messages) {
			let decrypted: IMessage;
			try {
				decrypted = await decryptMessage(message);
			} catch (error) {
				// A malformed payload never decrypts: it must not stop the room, so it stays out of the index.
				onError(error);
				continue;
			}
			if (!isE2EEMessage(decrypted)) continue;

			encrypted++;
			if (decrypted.e2e !== 'done' || isDecryptFailed(decrypted)) {
				failed++;
				keepPending(message);
				continue;
			}
			decryptedMessages.push(message);
			if (counts(message)) indexed++;
		}
		// A rejected write rejects here, so the checkpoint does not move and a pending message stays for the next retry.
		await writer.flush({ throwOnError: true });
		for (const message of decryptedMessages) {
			// A newer version that the live client failed to decrypt while this call ran stays pending for its retry.
			const pending = pendingDecrypt.get(message._id);
			if (pending && !(updatedAtOf(pending) > updatedAtOf(message))) pendingDecrypt.delete(message._id);
		}
		return { indexed, kept: encrypted, noneDecrypted: encrypted > 0 && failed === encrypted, someFailed: failed > 0 };
	};

	/** Removes the deletion placeholders of the page from the index and from the pending set. */
	const removeDeletionPlaceholders = async (messages: IMessage[]): Promise<number> => {
		const ids = messages.filter(isDeletionPlaceholder).map(({ _id }) => _id);
		if (!ids.length) return 0;
		await writer.remove(ids, { throwOnError: true });
		for (const id of ids) pendingDecrypt.delete(id);
		return ids.length;
	};

	/**
	 * Drops the messages of the room from before its first backfill page, indexed or pending: one of them can be deleted while
	 * the client is away, and no catch-up reads a delete from before that page. With a depth of 0 nothing indexes them again,
	 * so they stay.
	 */
	const removeRowsFromBeforeFirstPage = async (rid: string) => {
		if (maxAgeMs === 0) return;
		for (const { _id } of pendingOf(rid)) pendingDecrypt.delete(_id);
		await writer.flush({ throwOnError: true });
		await backend.removeRoom(rid);
	};

	/** Returns true when it dropped the progress instead, because the cap dropped pending messages that it covers. */
	const saveProgressOnceKeyed = async (rid: string): Promise<boolean> => {
		if (!(await hasRoomKey(rid))) return false;

		const backfill = unsavedBackfill.get(rid);
		if (droppedPending.delete(rid)) {
			// A catch-up in progress would continue past the dropped messages: the next one starts from the saved `lastUpdate`.
			catchUps.delete(rid);
			unsavedBackfill.delete(rid);
			unsavedLastUpdate.delete(rid);
			if (backfill) backfilled.set(rid, backfill.counted);
			return true;
		}

		// The messages that a running catch-up left pending are retried now: it saves its own time when it ends.
		const catchUp = catchUps.get(rid);
		if (catchUp?.keepsPending) catchUps.set(rid, { ...catchUp, keepsPending: false });

		const lastUpdate = unsavedLastUpdate.get(rid);
		if (backfill === undefined && lastUpdate === undefined) return false;

		const { backfillCursor, backfillCount, limitedSince, limitedBy, ...state }: E2EESearchRoomState = (await backend.getRoomState(rid)) ?? {
			backfillDone: false,
		};
		const cursor = backfill ? !backfill.done && backfill.cursor : backfillCursor;
		const count = backfill ? backfilled.get(rid) : backfillCount;
		await backend.setRoomState(rid, {
			...state,
			...(lastUpdate !== undefined && { lastUpdate }),
			...(backfill && { backfillDone: backfill.done }),
			...(cursor && { backfillCursor: cursor, ...(count !== undefined && { backfillCount: count }) }),
			...(backfill ? backfill.limit : limitedSince !== undefined && { limitedSince, limitedBy }),
		});
		unsavedBackfill.delete(rid);
		unsavedLastUpdate.delete(rid);
		return false;
	};

	const reachesFurther = (limitedBy: E2EESearchRoomState['limitedBy']): boolean => {
		if (!limitedBy) return false;
		if ('maxAgeMs' in limitedBy) return maxAgeMs === undefined || maxAgeMs > limitedBy.maxAgeMs;
		return maxBackfillMessagesPerRoom === undefined || maxBackfillMessagesPerRoom > limitedBy.maxMessages;
	};

	const isBackfillDone = (state: E2EESearchRoomState | undefined): boolean =>
		state?.backfillDone === true && !reachesFurther(state.limitedBy);

	/** The messages that the backfill indexed up to its cursor. A room that a larger limit reopened counts again from its newest message. */
	const backfillCountOf = (rid: string, state: E2EESearchRoomState): number =>
		backfilled.get(rid) ?? (state.backfillDone ? 0 : (state.backfillCount ?? 0));

	/** The page size that keeps the backfill under the message limit. */
	const backfillPageSize = (counted: number): number =>
		maxBackfillMessagesPerRoom === undefined ? pageSize : Math.max(1, Math.min(pageSize, maxBackfillMessagesPerRoom - counted));

	/**
	 * Where the catch-up of a room starts after its first backfill page. An empty room starts at 0, not at the client clock,
	 * which can be ahead of the server's. With a depth of 0 the newest message before the start is history, so the catch-up
	 * starts after its millisecond.
	 */
	const firstLastUpdate = (updatedAts: number[]): number => (updatedAts.length ? Math.max(...updatedAts) + (maxAgeMs === 0 ? 1 : 0) : 0);

	return {
		isBackfillDone,

		async backfillRoomPage(rid, { waitForKey = false } = {}) {
			const state: E2EESearchRoomState = (await backend.getRoomState(rid)) ?? { backfillDone: false };
			if (isBackfillDone(state)) return { done: true, indexed: 0 };
			const unsaved = unsavedBackfill.get(rid);
			if (unsaved?.done) return { done: true, indexed: 0 };
			// A page that waits for its key keeps its place in memory only, as the saved state is still the old one. Else a room
			// that a larger limit reopened reads its history again from the newest message.
			let fromCursor = unsaved?.cursor;
			if (!unsaved && !state.backfillDone) fromCursor = state.backfillCursor;

			const startedAt = now();
			const counted = backfillCountOf(rid, state);
			const page = await syncMessages({
				roomId: rid,
				type: 'UPDATED',
				count: backfillPageSize(counted),
				previous: fromCursor === undefined ? previousCursorAt(startedAt) : toCompoundPreviousCursor(fromCursor),
			});

			if (state.lastUpdate === undefined) await removeRowsFromBeforeFirstPage(rid);
			await removeDeletionPlaceholders(page.updated);
			const oldestSendTime = oldestSendTimeAt(startedAt);
			const inDepth = page.updated.filter((message) => isInDepth(message, oldestSendTime));
			const { indexed, kept, noneDecrypted, someFailed } = await decryptAll(inDepth.filter((message) => !isDeletionPlaceholder(message)));
			if (waitForKey && noneDecrypted) return { done: false, indexed, waitingForKey: true, rateLimit: page.rateLimit };
			const reachedLimit = maxBackfillMessagesPerRoom !== undefined && counted + kept >= maxBackfillMessagesPerRoom;

			const updatedAts = page.updated.map(updatedAtOf);
			const oldest = updatedAts.length ? Math.min(...updatedAts) : undefined;
			const cursor = page.cursor?.previous ?? undefined;
			// A message is never sent after its last update, so no older page holds a message inside the depth limit.
			const reachedDepth = oldestSendTime !== undefined && oldest !== undefined && oldest < oldestSendTime;
			const done = !cursor || page.updated.length === 0 || reachedDepth || reachedLimit;
			const limit = roomLimitOf({
				reachedDepth,
				oldestSendTime,
				maxAgeMs,
				reachedLimit,
				hasOlderPage: !!cursor,
				oldest,
				maxMessages: maxBackfillMessagesPerRoom,
			});

			const lastUpdate = state.lastUpdate ?? firstLastUpdate(updatedAts);

			const keepsPending = unsaved !== undefined || (someFailed && !(await hasRoomKey(rid)));
			await backend.setRoomState(
				rid,
				keepsPending
					? { ...state, lastUpdate }
					: {
							lastUpdate,
							...(!done && { backfillCursor: cursor, backfillCount: counted + kept }),
							backfillDone: done,
							...limit,
						},
			);
			if (keepsPending) unsavedBackfill.set(rid, { cursor, done, counted: unsaved?.counted ?? counted, limit });
			// Counted only after the state is saved: a page read again from the same cursor does not count twice.
			backfilled.set(rid, counted + kept);

			return { done, indexed, rateLimit: page.rateLimit };
		},

		async catchUpRoomPage(rid, { waitForKey = false } = {}) {
			const state = await backend.getRoomState(rid);
			if (state?.lastUpdate === undefined) return { done: true, indexed: 0, removed: 0 };

			const lastUpdate = unsavedLastUpdate.get(rid) ?? state.lastUpdate;
			const catchUp: CatchUp = catchUps.get(rid) ?? {
				type: 'UPDATED',
				from: lastUpdate,
				cursor: nextCursorFrom(lastUpdate),
				newestUpdate: lastUpdate,
			};
			const page = await syncMessages({ roomId: rid, type: catchUp.type, count: pageSize, next: catchUp.cursor });

			let indexed = 0;
			let removed = 0;
			let { newestUpdate, keepsPending } = catchUp;
			const deletedIds = page.deleted.map(({ _id }) => _id);
			if (catchUp.type === 'UPDATED') {
				removed = await removeDeletionPlaceholders(page.updated);
				// With a depth of 0 the catch-up reads only changes after the index started: a limit at now would remove new messages.
				const oldestSendTime = maxAgeMs === 0 ? undefined : oldestSendTimeAt(now());
				const outOfDepth = page.updated
					.filter((message) => !isDeletionPlaceholder(message) && !isInDepth(message, oldestSendTime))
					.map(({ _id }) => _id);
				if (outOfDepth.length) {
					// Sent before the depth limit: not indexed, and an older version of it leaves the index, so its old text is not found.
					await writer.remove(outOfDepth, { deleted: false, throwOnError: true });
					for (const id of outOfDepth) pendingDecrypt.delete(id);
				}
				// The messages of the `from` millisecond were indexed by the read that set `lastUpdate`, so they are not new.
				const isNew = (message: IMessage) => updatedAtOf(message) !== catchUp.from;
				const decrypted = await decryptAll(
					page.updated.filter((message) => !isDeletionPlaceholder(message) && isInDepth(message, oldestSendTime)),
					isNew,
				);
				// The cursor does not move, so the page is read again after the key arrives.
				if (waitForKey && decrypted.noneDecrypted)
					return { done: false, indexed: decrypted.indexed, removed, waitingForKey: true, rateLimit: page.rateLimit };
				indexed = decrypted.indexed;
				keepsPending ||= decrypted.someFailed && !(await hasRoomKey(rid));
				newestUpdate = Math.max(newestUpdate, ...page.updated.map(updatedAtOf));
			} else if (deletedIds.length) {
				// A failed remove rejects, so `lastUpdate` does not move past the deletes and the next catch-up reads them again.
				await writer.remove(deletedIds, { throwOnError: true });
				for (const id of deletedIds) pendingDecrypt.delete(id);
				removed = deletedIds.length;
			}
			const result = { indexed, removed, rateLimit: page.rateLimit };

			const next = page.cursor?.next;
			if (next) {
				catchUps.set(rid, { ...catchUp, cursor: next, newestUpdate, keepsPending });
				return { done: false, ...result };
			}
			if (catchUp.type === 'UPDATED') {
				catchUps.set(rid, { ...catchUp, type: 'DELETED', cursor: nextCursorFrom(catchUp.from), newestUpdate, keepsPending });
				return { done: false, ...result };
			}

			// A delete can be newer than an update that landed between the two reads: counting it would skip that update.
			catchUps.delete(rid);
			if (keepsPending || unsavedLastUpdate.has(rid)) {
				unsavedLastUpdate.set(rid, newestUpdate);
				return { done: true, ...result };
			}
			const latest = (await backend.getRoomState(rid)) ?? state;
			await backend.setRoomState(rid, { ...latest, lastUpdate: newestUpdate });
			return { done: true, ...result };
		},

		async retryPendingDecrypt(rid) {
			const pending = pendingOf(rid);
			const { indexed } = pending.length ? await decryptAll(pending) : { indexed: 0 };
			return (await saveProgressOnceKeyed(rid)) ? { indexed, readAgain: true } : { indexed };
		},

		addPendingDecrypt(message) {
			keepPending(message);
		},

		getPendingDecrypt(rid) {
			return pendingOf(rid);
		},

		countPendingDecrypt(rids) {
			let count = 0;
			for (const { rid } of pendingDecrypt.values()) if (rids.has(rid)) count++;
			return count;
		},

		forgetRoom(rid) {
			for (const message of pendingOf(rid)) pendingDecrypt.delete(message._id);
			catchUps.delete(rid);
			backfilled.delete(rid);
			unsavedBackfill.delete(rid);
			unsavedLastUpdate.delete(rid);
			droppedPending.delete(rid);
		},
	};
};
