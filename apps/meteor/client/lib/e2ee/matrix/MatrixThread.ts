import type { IRoom, MatrixThreadRelation } from '@rocket.chat/core-typings';

import { isMatrixEncryptedMessage, MEGOLM_ALGORITHM } from '../../../../lib/isMatrixEncryptedMessage';
import type { MatrixMessage } from './MatrixFailures';

export const validMatrixEventId = (id: unknown): id is string => typeof id === 'string' && /^\$\S{1,254}$/.test(id);

export type MatrixReplyDestination =
	| { thread: string; previous?: string; replyTo?: string }
	| { thread?: never; previous?: never; replyTo: string };

export function matrixReplyRelation(destination: MatrixReplyDestination): MatrixThreadRelation | { 'm.in_reply_to': { event_id: string } } {
	const { thread, replyTo } = destination;
	const eventId = replyTo ?? destination.previous ?? thread;
	if (!validMatrixEventId(eventId)) throw new Error('Invalid Matrix reply target');
	const reply = { 'm.in_reply_to': { event_id: eventId } };
	if (thread === undefined) return reply;
	if (!validMatrixEventId(thread)) throw new Error('Invalid Matrix thread root');
	return { rel_type: 'm.thread', event_id: thread, is_falling_back: replyTo === undefined, ...reply };
}

/** A thread's compatibility fallback is not a user-selected quote. */
export function matrixReplyTarget(relation: Record<string, unknown> | undefined, eventId: string): string | undefined {
	if (!relation) return;
	if (relation.rel_type !== undefined && (!matrixThreadTarget(relation, eventId) || relation.is_falling_back === true)) return;
	const reply = relation['m.in_reply_to'];
	if (!reply || typeof reply !== 'object' || !('event_id' in reply) || !validMatrixEventId(reply.event_id) || reply.event_id === eventId)
		return;
	return reply.event_id;
}

// Matrix clients can point the fallback at the most recent reply instead of the root.
export function matrixThreadTarget(relation: Record<string, unknown> | undefined, eventId: string): string | undefined {
	if (relation?.rel_type !== 'm.thread' || !validMatrixEventId(relation.event_id) || relation.event_id === eventId) return;
	const reply = relation['m.in_reply_to'];
	if (
		reply !== undefined &&
		(!reply || typeof reply !== 'object' || !('event_id' in reply) || !validMatrixEventId(reply.event_id) || reply.event_id === eventId)
	)
		return;
	if (relation.is_falling_back !== undefined && typeof relation.is_falling_back !== 'boolean') return;
	return relation.event_id;
}

export function matrixThreadRoot(room: IRoom, message: MatrixMessage): string | undefined {
	const { federation, content } = message;
	if (
		!room.federated ||
		!room.federation?.mrid ||
		(room.t !== 'p' && room.t !== 'd') ||
		room._id !== message.rid ||
		!message._id ||
		message.tmid ||
		message._hidden ||
		message.temp ||
		message.t !== 'e2e' ||
		message.e2e !== 'done' ||
		(!message.matrixText && !message.matrixMedia) ||
		content?.algorithm !== MEGOLM_ALGORITHM ||
		!federation?.sender ||
		!validMatrixEventId(federation.eventId)
	)
		return;
	const relation = content['m.relates_to'];
	if (relation && (relation.rel_type !== undefined || !matrixReplyTarget(relation, federation.eventId))) return;
	return federation.eventId;
}

export const isMatrixThreadUnavailable = (room: IRoom, message: MatrixMessage): boolean =>
	(!!room.federation?.encryption || isMatrixEncryptedMessage(message)) && !matrixThreadRoot(room, message);
