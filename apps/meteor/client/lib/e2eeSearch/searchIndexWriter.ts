import type { IEditedMessage, IMessage } from '@rocket.chat/core-typings';
import type { E2EESearchDoc, E2EESearchRoomState, ISearchIndexBackend } from '@rocket.chat/desktop-api';

import { cutSearchDocBody, isDecryptFailed, isDeletionPlaceholder, toSearchDoc } from './toSearchDoc';

/** The most documents that the desktop index accepts in one `upsert` call (`MAX_BATCH_SIZE` in the desktop `validate.ts`). */
const MAX_DOCS_PER_CALL = 500;

/** The most body characters that the desktop index accepts in one `upsert` call (`MAX_BATCH_BODY_LENGTH`). */
const MAX_BODY_LENGTH_PER_CALL = 2 * 1024 * 1024;

/** How many deleted message ids the writer remembers, so a decrypt that ends after the delete does not index the message again. */
const MAX_DELETED_IDS = 5000;

type SearchIndexWriterOptions = {
	/** The backend of the open index, or `undefined` when no index is open. */
	getBackend: () => ISearchIndexBackend | undefined;
	/** How long the writer collects documents before it sends them in one call. */
	delayMs?: number;
	onError?: (error: unknown) => void;
	/** Reports a rejected upsert. The text names documents by id only, never their words. */
	onWarn?: (message: string) => void;
	/** True while the room is indexed. A decrypt that ends after the user left the room adds no rows. */
	isRoomSubscribed?: (rid: string) => boolean;
	/** The backfill depth limit of the crawler. A message sent before it stays out of the index. `undefined` sets no limit. */
	getMaxAgeMs?: () => number | undefined;
	/** When the open index opened. With a depth limit of 0, only the messages sent after it are new. */
	getOpenedAt?: () => number | undefined;
	/** The per-room message limit of the backfill. With one, a message that the room view loads stays inside the indexed range. */
	getMaxMessagesPerRoom?: () => number | undefined;
	now?: () => number;
};

export type SearchIndexWriter = {
	/** Queues the search document of a decrypted E2EE message. A deletion placeholder or an emptied message leaves the index. */
	index(message: IMessage): void;
	/**
	 * Returns an `index` bound to the index open now. Call it before an asynchronous decrypt starts. `depthChecked` is for the
	 * crawler, which applies its own depth limit.
	 */
	bindToOpenIndex(options?: { depthChecked?: boolean }): (message: IMessage) => void;
	/**
	 * Removes messages from the index and from the queue. A deleted message (the default) is never indexed again. Use
	 * `{ deleted: false }` when the message stays and only its document must go.
	 */
	remove(ids: string[], options?: { deleted?: boolean; throwOnError?: boolean }): Promise<void>;
	/**
	 * Sends the queued documents now. With `throwOnError`, rejects when the open index rejected a document or a remove that
	 * nobody waited for since the last such flush, so a caller can keep its checkpoint.
	 */
	flush(options?: { throwOnError?: boolean }): Promise<void>;
	/** Calls the listener after the index took documents or removed them. Returns the function that removes it. */
	subscribe(listener: () => void): () => void;
	/** Counts the changes that `subscribe` reports. */
	getVersion(): number;
	dispose(): void;
};

/** An error of the desktop index can reach the page with its name only in the message. */
const isDesktopError = (error: unknown, name: string): boolean =>
	error instanceof Error && (error.name === name || error.message.includes(name));

/** True when the desktop index is at its size limit. */
export const isSearchIndexFullError = (error: unknown): boolean => isDesktopError(error, 'E2EESearchQuotaError');

/** True when the desktop index refused the documents themselves: another error says nothing about them. */
const isRejectedInputError = (error: unknown): boolean => isDesktopError(error, 'E2EESearchInputError');

const isDecryptedE2EEMessage = (message: IMessage): boolean => message.t === 'e2e' && message.e2e === 'done' && !isDecryptFailed(message);

/**
 * The oldest last update that the backfill of a room covers, or `undefined` when it covers every message. The backfill reads
 * the messages by last update, so a message updated before it is outside the indexed range.
 */
export const indexedRangeStart = (state: E2EESearchRoomState | undefined): number | undefined => {
	if (!state) return undefined;
	if (state.backfillDone) return state.limitedBy && 'maxMessages' in state.limitedBy ? state.limitedSince : undefined;
	const cursor = Number.parseInt(`${state.backfillCursor ?? ''}`, 10);
	return Number.isFinite(cursor) ? cursor : undefined;
};

const toCalls = (docs: E2EESearchDoc[]): E2EESearchDoc[][] => {
	const calls: E2EESearchDoc[][] = [];
	let current: E2EESearchDoc[] = [];
	let bodyLength = 0;

	for (const doc of docs) {
		if (current.length === MAX_DOCS_PER_CALL || bodyLength + doc.body.length > MAX_BODY_LENGTH_PER_CALL) {
			calls.push(current);
			current = [];
			bodyLength = 0;
		}
		current.push(doc);
		bodyLength += doc.body.length;
	}

	if (current.length) calls.push(current);
	return calls;
};

/**
 * Sends the search documents of decrypted messages to the open local index in batches. One user's words never reach
 * another user's index.
 */
export const createSearchIndexWriter = ({
	getBackend,
	delayMs = 500,
	onError = () => undefined,
	onWarn = () => undefined,
	isRoomSubscribed = () => true,
	getMaxAgeMs = () => undefined,
	getOpenedAt = () => undefined,
	getMaxMessagesPerRoom = () => undefined,
	now = Date.now,
}: SearchIndexWriterOptions): SearchIndexWriter => {
	let queue = new Map<string, E2EESearchDoc>();
	/** Queued documents that the room view loaded, not the crawler: they must be inside the indexed range of their room. */
	let fromRoomView = new Set<string>();
	let queueBackend: ISearchIndexBackend | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let deletedIds = new Set<string>();
	/** Upserts and removes run one after the other, so a remove never lands before an upsert of the same message. */
	let calls: Promise<void> = Promise.resolve();
	let version = 0;
	/** The first rejected document or remove of an index that no flush with `throwOnError` reported yet. */
	let unreportedFailure: { error: unknown; backend: ISearchIndexBackend } | undefined;
	const listeners = new Set<() => void>();

	const changed = () => {
		version++;
		for (const listener of [...listeners]) listener();
	};

	const enqueue = (call: () => Promise<void>): Promise<void> => {
		calls = calls.then(call, call);
		return calls;
	};

	const rememberDeleted = (ids: string[]) => {
		for (const id of ids) {
			deletedIds.delete(id);
			deletedIds.add(id);
		}
		if (deletedIds.size > MAX_DELETED_IDS) {
			deletedIds = new Set([...deletedIds].slice(-MAX_DELETED_IDS));
		}
	};

	const clearTimer = () => {
		if (timer !== undefined) clearTimeout(timer);
		timer = undefined;
	};

	/** Drops the room-view documents that the message limit keeps out: the backfill would not count them. */
	const keepInIndexedRange = async (backend: ISearchIndexBackend, docs: E2EESearchDoc[], unchecked: Set<string>) => {
		if (getMaxMessagesPerRoom() === undefined || unchecked.size === 0) return docs;
		const starts = new Map<string, number | undefined>();
		for (const rid of new Set(docs.filter((doc) => unchecked.has(doc.id)).map((doc) => doc.rid))) {
			try {
				starts.set(rid, indexedRangeStart(await backend.getRoomState(rid)));
			} catch (error) {
				onError(error);
			}
		}
		return docs.filter((doc) => {
			const start = unchecked.has(doc.id) ? starts.get(doc.rid) : undefined;
			return start === undefined || doc.updatedAt >= start;
		});
	};

	const flush = ({ throwOnError = false }: { throwOnError?: boolean } = {}) => {
		clearTimer();
		const activeBackend = getBackend();
		const backend = queueBackend;
		const docs = [...queue.values()];
		const unchecked = fromRoomView;
		queue = new Map();
		fromRoomView = new Set();
		queueBackend = undefined;

		const flushing =
			!backend || docs.length === 0
				? calls
				: enqueue(async () => {
						for (const call of toCalls(await keepInIndexedRange(backend, docs, unchecked))) {
							if (!(await upsert(backend, call))) break;
						}
						if (getBackend() === backend) changed();
					});
		if (!throwOnError) return flushing;
		return flushing.then(() => {
			const failure = unreportedFailure;
			unreportedFailure = undefined;
			// A failure of another index (before a logout or a reopen) does not concern the caller of this index.
			if (failure && failure.backend === activeBackend) throw failure.error;
		});
	};

	const fail = (backend: ISearchIndexBackend, error: unknown) => {
		if (unreportedFailure?.backend !== backend) unreportedFailure = { error, backend };
		onError(error);
	};

	/**
	 * Sends the documents. A call that the index refused for its input is split until the refused document is found, which
	 * gets one retry with a shorter body. Returns false when the call failed for another reason: the next calls would fail too.
	 */
	const upsert = async (backend: ISearchIndexBackend, docs: E2EESearchDoc[]): Promise<boolean> => {
		if (getBackend() !== backend) return true;
		try {
			await backend.upsert(docs);
		} catch (error) {
			if (getBackend() !== backend) return true;
			if (!isRejectedInputError(error)) {
				fail(backend, error);
				return false;
			}

			if (docs.length > 1) {
				onWarn(`The index rejected an upsert of ${docs.length} documents; sending it again in two halves`);
				const half = Math.ceil(docs.length / 2);
				return (await upsert(backend, docs.slice(0, half))) && upsert(backend, docs.slice(half));
			}

			const [doc] = docs;
			const body = cutSearchDocBody(doc.body, Math.floor(doc.body.length / 2));
			onWarn(
				`The index rejected document ${doc.id}; sending it again with its body cut from ${doc.body.length} to ${body.length} characters`,
			);
			try {
				await backend.upsert([{ ...doc, body }]);
			} catch (retryError) {
				if (getBackend() !== backend) return true;
				onWarn(`The index rejected document ${doc.id} also with its body cut; it is not indexed`);
				fail(backend, retryError);
				return isRejectedInputError(retryError);
			}
		}
		return true;
	};

	const remove = (ids: string[], { deleted = true, throwOnError = false }: { deleted?: boolean; throwOnError?: boolean } = {}) => {
		if (deleted) rememberDeleted(ids);

		const backend = getBackend();
		if (!backend || ids.length === 0) return calls;

		if (queueBackend === backend) {
			ids.forEach((id) => {
				queue.delete(id);
				fromRoomView.delete(id);
			});
		}

		let failure: { error: unknown } | undefined;
		const removing = enqueue(async () => {
			for (let start = 0; start < ids.length; start += MAX_DOCS_PER_CALL) {
				if (getBackend() !== backend) return;
				try {
					await backend.remove(ids.slice(start, start + MAX_DOCS_PER_CALL));
				} catch (error) {
					if (!throwOnError) {
						// A caller that does not wait for the remove learns of its failure from the next strict flush.
						fail(backend, error);
						continue;
					}
					failure ??= { error };
					onError(error);
				}
			}
			if (getBackend() === backend) changed();
		});
		if (!throwOnError) return removing;
		return removing.then(() => {
			if (failure) throw failure.error;
		});
	};

	/** The live client loads old messages too (a scroll back), which the depth limit keeps out of the index. */
	const isBeforeDepthLimit = (message: IMessage, ts: number): boolean => {
		const maxAgeMs = getMaxAgeMs();
		if (maxAgeMs === undefined) return false;
		if (maxAgeMs > 0) return ts < now() - maxAgeMs;
		// A limit at now with a depth of 0 would drop each live message, which reaches the client after it was sent.
		// An edit after the open is new too: the message can be in the index from an earlier open.
		const openedAt = getOpenedAt();
		const editedAt = new Date((message as Partial<IEditedMessage>).editedAt ?? 0).getTime() || 0;
		return openedAt !== undefined && Math.max(ts, editedAt) < openedAt;
	};

	const index = (message: IMessage, backend: ISearchIndexBackend | undefined, { depthChecked = false } = {}) => {
		if (!backend || getBackend() !== backend) return;

		if (isDeletionPlaceholder(message)) {
			// A room shows its placeholders again on each load: one remove per message is enough.
			if (message._id && isRoomSubscribed(message.rid) && !deletedIds.has(message._id)) void remove([message._id]);
			return;
		}

		const doc = toSearchDoc(message);
		if (!doc) {
			// An edit left the message with no text: the document of its old text goes.
			if (message._id && isRoomSubscribed(message.rid) && isDecryptedE2EEMessage(message)) void remove([message._id], { deleted: false });
			return;
		}
		if (deletedIds.has(doc.id) || !isRoomSubscribed(doc.rid) || (!depthChecked && isBeforeDepthLimit(message, doc.ts))) return;

		if (queueBackend !== backend) {
			queue = new Map();
			fromRoomView = new Set();
			queueBackend = backend;
		}

		// Decrypts end out of order (a quote can delay one): the newest version of the message wins, with its origin.
		const queued = queue.get(doc.id);
		if (queued && queued.updatedAt > doc.updatedAt) return;

		queue.delete(doc.id);
		queue.set(doc.id, doc);
		if (depthChecked) fromRoomView.delete(doc.id);
		else fromRoomView.add(doc.id);

		if (timer === undefined) {
			timer = setTimeout(() => void flush(), delayMs);
		}
	};

	return {
		index: (message) => index(message, getBackend()),
		bindToOpenIndex(options) {
			const backend = getBackend();
			return (message) => index(message, backend, options);
		},
		flush,
		remove,
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		getVersion: () => version,
		dispose() {
			clearTimer();
			queue = new Map();
			fromRoomView = new Set();
			queueBackend = undefined;
			deletedIds = new Set();
			unreportedFailure = undefined;
		},
	};
};
