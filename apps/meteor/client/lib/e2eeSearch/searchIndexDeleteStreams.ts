import type { DeleteMessageBulkEvent } from './searchIndexDeletes';

export type SearchIndexDeleteHandlers = {
	onDelete: (event: { _id: string; rid: string }) => void;
	onDeleteBulk: (event: DeleteMessageBulkEvent) => void;
};

type SearchIndexDeleteStreamsOptions = SearchIndexDeleteHandlers & {
	/** Starts the delete streams of one room. Returns the function that stops them. */
	subscribe: (rid: string, handlers: SearchIndexDeleteHandlers) => () => void;
};

export type SearchIndexDeleteStreams = {
	/** Follows the deletes of exactly these rooms: it starts the streams of new rooms and stops the others. */
	sync(rids: ReadonlySet<string>): void;
};

/**
 * Follows the deletes of indexed rooms that have no open room stream. Deleting an older message does not move the room's
 * activity, so without these streams the deleted message stays searchable until the next catch-up of the room.
 */
export const createSearchIndexDeleteStreams = ({
	subscribe,
	onDelete,
	onDeleteBulk,
}: SearchIndexDeleteStreamsOptions): SearchIndexDeleteStreams => {
	const streams = new Map<string, () => void>();
	return {
		sync(rids) {
			for (const [rid, stop] of streams) {
				if (rids.has(rid)) continue;
				stop();
				streams.delete(rid);
			}
			for (const rid of rids) {
				if (!streams.has(rid)) streams.set(rid, subscribe(rid, { onDelete, onDeleteBulk }));
			}
		},
	};
};
