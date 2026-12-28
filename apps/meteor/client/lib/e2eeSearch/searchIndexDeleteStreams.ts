import type { DeleteMessageBulkEvent } from './searchIndexDeletes';

export type SearchIndexDeleteHandlers = {
	onDelete: (event: { _id: string; rid: string }) => void;
	onDeleteBulk: (event: DeleteMessageBulkEvent) => void;
};

type SearchIndexDeleteStreamsOptions = SearchIndexDeleteHandlers & {
	/** Starts the delete streams of one room. Returns the function that stops them. */
	subscribe: (rid: string, handlers: SearchIndexDeleteHandlers) => () => void;
	/** The most rooms to follow: each room holds two server subscriptions for the whole session. */
	maxRooms?: number;
};

export type SearchIndexDeleteStreams = {
	/**
	 * Follows the deletes of these rooms, up to the most rooms: it stops the streams of the rooms not in the set, and
	 * starts the streams of the first new rooms while there is room.
	 */
	sync(rids: ReadonlySet<string>): void;
	/** True when each `sync` since the start of the last catch-up follows every room of its set: no room missed a delete. */
	followsAll(): boolean;
	/** A catch-up of every room starts: it reads the deletes that a room left out by the most rooms missed before. */
	noteCatchUpStart(): void;
};

/**
 * Follows the deletes of indexed rooms that have no open room stream. Deleting an older message does not move the room's
 * activity, so without these streams the deleted message stays searchable until the next catch-up of the room.
 */
export const createSearchIndexDeleteStreams = ({
	subscribe,
	onDelete,
	onDeleteBulk,
	maxRooms = Infinity,
}: SearchIndexDeleteStreamsOptions): SearchIndexDeleteStreams => {
	const streams = new Map<string, () => void>();
	let rooms: ReadonlySet<string> = new Set();
	let followsAll = true;
	const followsRooms = () => [...rooms].every((rid) => streams.has(rid));
	return {
		sync(rids) {
			for (const [rid, stop] of streams) {
				if (rids.has(rid)) continue;
				stop();
				streams.delete(rid);
			}
			// A followed room keeps its streams while it is in the set, so a new message in another room does not swap them.
			for (const rid of rids) {
				if (streams.size >= maxRooms) break;
				if (!streams.has(rid)) streams.set(rid, subscribe(rid, { onDelete, onDeleteBulk }));
			}
			rooms = rids;
			followsAll &&= followsRooms();
		},
		followsAll: () => followsAll,
		noteCatchUpStart() {
			followsAll = followsRooms();
		},
	};
};
