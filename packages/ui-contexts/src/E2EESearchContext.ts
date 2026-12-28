import type { IMessage } from '@rocket.chat/core-typings';
import { createContext } from 'react';

type Store<T> = {
	get(): T;
	subscribe(callback: () => void): () => void;
};

export type E2EESearchStatus = 'closed' | 'opening' | 'open' | 'failed' | 'unavailable';

export type E2EESearchSettings = {
	enabled: boolean;
	/** The encrypted rooms that the user chose to index on this device. */
	rooms: string[];
};

export type E2EESearchProgress = {
	status: 'stopped' | 'indexing' | 'backing-off' | 'done';
	rooms: number;
	roomsDone: number;
	roomsSkipped: number;
	indexed: number;
	pendingDecrypt: number;
};

export type E2EESearchHit = {
	id: string;
	rid: string;
	tmid?: string;
	uid: string;
	username: string;
	ts: number;
	/** HTML: the message text is escaped, and only `<mark>` tags are added. */
	snippet: string;
};

/** What the running indexing does with the history of a room: `skipped` rooms are not tried again before the next run. */
export type E2EESearchRoomBackfill = 'pending' | 'skipped' | 'finished';

/** How much of the history of a room the index holds. */
export type E2EESearchRoomCoverage =
	| { done: true; limitedSince?: number }
	| { done: false; since?: number; backfill: E2EESearchRoomBackfill };

export type E2EESearchParams = {
	searchText: string;
	rid: string;
	limit: number;
	/** The logged-in user, for `from:me`. */
	self?: { uid: string };
	utcOffset?: number;
	signal?: AbortSignal;
};

/** The open index. Each open of the index gives a new object, with its own `id`. */
export type E2EESearchIndex = {
	id: number;
	search(params: E2EESearchParams): Promise<E2EESearchHit[]>;
	getRoomCoverage(rid: string): Promise<E2EESearchRoomCoverage>;
};

export type E2EESearchContextValue = {
	/** Whether the host has a local search index. */
	available: boolean;
	/** Whether the host can add a room to the index from the search. */
	canIndexRoom: boolean;
	status: Store<E2EESearchStatus>;
	settings: Store<E2EESearchSettings | undefined>;
	progress: Store<E2EESearchProgress | undefined>;
	/** Counts the changes of the index. */
	indexVersion: Store<number>;
	/** The index while it is open, otherwise `undefined`. */
	index: Store<E2EESearchIndex | undefined>;
	/** The author of a message that the client has loaded. */
	queryLoadedMessageAuthor(messageId: string): Store<IMessage['u'] | undefined>;
	indexRoom(rid: string): Promise<boolean>;
	openSettings(): void;
	requestRoomCatchUp(rid: string): void;
};

const constant = <T>(value: T): Store<T> => ({ get: () => value, subscribe: () => () => undefined });

export const E2EESearchContext = createContext<E2EESearchContextValue>({
	available: false,
	canIndexRoom: false,
	status: constant<E2EESearchStatus>('closed'),
	settings: constant(undefined),
	progress: constant(undefined),
	indexVersion: constant(0),
	index: constant(undefined),
	queryLoadedMessageAuthor: () => constant(undefined),
	indexRoom: async () => false,
	openSettings: () => undefined,
	requestRoomCatchUp: () => undefined,
});
