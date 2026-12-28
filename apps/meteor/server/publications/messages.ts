import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import type { MessagesPageCursor } from '@rocket.chat/model-typings';
import { Messages } from '@rocket.chat/models';
import type { FindOptions } from 'mongodb';

import { canAccessRoomIdAsync } from '../lib/authorization/canAccessRoom';
import { getChannelHistory } from '../meteor-methods/messages/getChannelHistory';

type CursorPaginationType = 'UPDATED' | 'DELETED';

export function extractTimestampFromCursor(cursor: string): Date {
	const timestamp = parseInt(cursor, 10);

	if (isNaN(timestamp) || new Date(timestamp).toString() === 'Invalid Date') {
		throw new Error('Invalid Date');
	}

	return new Date(timestamp);
}

/** A cursor is `<ms>`, or `<ms>_<_id>` for a position inside a millisecond. */
const parseCursor = (cursor: string): MessagesPageCursor => {
	const separator = cursor.indexOf('_');
	if (separator === -1) return { at: extractTimestampFromCursor(cursor) };
	return { at: extractTimestampFromCursor(cursor.slice(0, separator)), id: cursor.slice(separator + 1) };
};

/** A caller that sends a compound cursor gets compound cursors back; one that sends `<ms>` keeps getting `<ms>`. */
const isCompoundCursor = (cursor?: string): boolean => cursor?.includes('_') ?? false;

export function mountCursorQuery({
	next,
	previous,
	count,
	type = 'UPDATED',
}: {
	next?: string;
	previous?: string;
	count: number;
	type?: CursorPaginationType;
}): {
	cursor: MessagesPageCursor;
	options: FindOptions<IMessage>;
} {
	const field = type === 'DELETED' ? '_deletedAt' : '_updatedAt';
	const direction = previous ? -1 : 1;
	const options: FindOptions<IMessage> = {
		sort: { [field]: direction, _id: direction },
		...(next || previous ? { limit: count + 1 } : {}),
	};

	if (next) {
		return { cursor: parseCursor(next), options };
	}

	if (previous) {
		return { cursor: { ...parseCursor(previous), before: true }, options };
	}

	return { cursor: { at: new Date(0) }, options };
}

export function mountCursorFromMessage(message: IMessage & { _deletedAt?: Date }, type: 'UPDATED' | 'DELETED', compound = false): string {
	const id = compound ? `_${message._id}` : '';

	if (type === 'UPDATED' && message._updatedAt) {
		return `${message._updatedAt.getTime()}${id}`;
	}

	if (type === 'DELETED' && message._deletedAt) {
		return `${message._deletedAt.getTime()}${id}`;
	}

	throw new ClientSafeError('error-cursor-not-found', 'Cursor not found', { method: 'messages/get' });
}

export function mountNextCursor(
	messages: IMessage[],
	count: number,
	type: CursorPaginationType,
	next?: string,
	previous?: string,
): string | null {
	if (messages.length === 0) {
		return null;
	}

	const compound = isCompoundCursor(next ?? previous);

	if (previous) {
		return mountCursorFromMessage(messages[0], type, compound);
	}

	if (messages.length <= count && next) {
		return null;
	}

	if (messages.length > count && next) {
		return mountCursorFromMessage(messages[messages.length - 2], type, compound);
	}

	return mountCursorFromMessage(messages[messages.length - 1], type, compound);
}

export function mountPreviousCursor(
	messages: IMessage[],
	count: number,
	type: CursorPaginationType,
	next?: string,
	previous?: string,
): string | null {
	if (messages.length === 0) {
		return null;
	}

	const compound = isCompoundCursor(next ?? previous);

	if (messages.length <= count && next) {
		return mountCursorFromMessage(messages[0], type, compound);
	}

	if (messages.length > count && next) {
		return mountCursorFromMessage(messages[0], type, compound);
	}

	if (messages.length <= count && previous) {
		return null;
	}

	if (messages.length > count && previous) {
		return mountCursorFromMessage(messages[messages.length - 2], type, compound);
	}

	return mountCursorFromMessage(messages[0], type, compound);
}

export async function handleWithoutPagination(rid: IRoom['_id'], lastUpdate: Date, fromTs?: Date) {
	const options: FindOptions<IMessage> = { sort: { ts: -1 } };

	const [updatedMessages, deletedMessages] = await Promise.all([
		Messages.findForUpdates(rid, { updatedAt: { $gt: lastUpdate }, minTs: fromTs }, options).toArray(),
		Messages.trashFindDeletedAfter(
			lastUpdate,
			{ rid, ...(fromTs && { ts: { $gte: fromTs } }) },
			{ projection: { _id: 1, _deletedAt: 1 }, ...options },
		).toArray(),
	]);

	return {
		updated: updatedMessages,
		deleted: deletedMessages,
	};
}

export async function handleCursorPagination(
	type: CursorPaginationType,
	rid: IRoom['_id'],
	count: number,
	next?: string,
	previous?: string,
): Promise<{
	updated: IMessage[];
	deleted: IMessage[];
	cursor?: {
		next: string | null;
		previous: string | null;
	};
}> {
	const { cursor: position, options } = mountCursorQuery({ next, previous, count, type });

	let response: IMessage[];
	if (type === 'UPDATED') {
		response = await Messages.findForUpdatesFromCursor(rid, position, options).toArray();
	} else {
		const deletedCursor = Messages.trashFindDeletedFromCursor(rid, position, { projection: { _id: 1, _deletedAt: 1 }, ...options });
		if (!deletedCursor) {
			throw new Error('The messages trash collection is not available');
		}
		response = await deletedCursor.toArray();
	}

	const cursor = {
		next: mountNextCursor(response, count, type, next, previous),
		previous: mountPreviousCursor(response, count, type, next, previous),
	};

	if (response.length > count) {
		response.pop();
	}

	return {
		updated: type === 'UPDATED' ? response : [],
		deleted: type === 'DELETED' ? response : [],
		cursor,
	};
}

export const getMessageHistory = async (
	rid: IRoom['_id'],
	fromId: string,
	{
		lastUpdate,
		fromTs,
		latestDate = new Date(),
		oldestDate,
		inclusive = false,
		count = 20,
		unreads = false,
		next,
		previous,
		type,
	}: {
		lastUpdate?: Date;
		fromTs?: Date;
		latestDate?: Date;
		oldestDate?: Date;
		inclusive?: boolean;
		count?: number;
		unreads?: boolean;
		next?: string;
		previous?: string;
		type?: CursorPaginationType;
	},
): Promise<
	| {
			updated: IMessage[];
			deleted: IMessage[];
			cursor?: {
				next: string | null;
				previous: string | null;
			};
	  }
	| false
	| IMessage[]
	| { messages: IMessage[]; firstUnread?: any; unreadNotLoaded?: number }
> => {
	if (!(await canAccessRoomIdAsync(rid, fromId))) {
		throw new ClientSafeError('error-not-allowed', 'Not allowed', { method: 'messages/get' });
	}

	if (type && !['UPDATED', 'DELETED'].includes(type)) {
		throw new ClientSafeError('error-type-param-not-supported', 'The "type" parameter must be either "UPDATED" or "DELETED"');
	}

	if ((next || previous) && !type) {
		throw new ClientSafeError(
			'error-type-param-required',
			'The "type" parameter is required when using the "next" or "previous" parameters',
		);
	}

	if (next && previous) {
		throw new ClientSafeError('error-cursor-conflict', 'You cannot provide both "next" and "previous" parameters');
	}

	if ((next || previous) && lastUpdate) {
		throw new ClientSafeError(
			'error-cursor-and-lastUpdate-conflict',
			'The attributes "next", "previous" and "lastUpdate" cannot be used together',
		);
	}

	// `fromTs` only bounds the query on the `lastUpdate` path; neither cursor pagination nor the channel
	// history fallback honors it, so accepting it there would silently widen the result set.
	if (fromTs && !lastUpdate) {
		throw new ClientSafeError('error-fromTs-requires-lastUpdate', 'The "fromTs" parameter can only be used together with "lastUpdate"');
	}

	const hasCursorPagination = !!((next || previous) && count !== null && type);

	if (!hasCursorPagination && !lastUpdate) {
		return getChannelHistory({ rid, fromUserId: fromId, latest: latestDate, oldest: oldestDate, inclusive, count, unreads });
	}

	if (lastUpdate) {
		return handleWithoutPagination(rid, lastUpdate, fromTs);
	}

	if (!type) {
		throw new ClientSafeError('error-param-required', 'The "type" or "lastUpdate" parameters must be provided');
	}

	return handleCursorPagination(type, rid, count, next, previous);
};
