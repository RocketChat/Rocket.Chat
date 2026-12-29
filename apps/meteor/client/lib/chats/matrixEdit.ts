import type { IRoom } from '@rocket.chat/core-typings';
import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { matrixReplyTarget, matrixThreadTarget, validMatrixEventId } from '@rocket.chat/e2ee-matrix/MatrixThread';

import { MEGOLM_ALGORITHM, isMatrixEncryptedMessage } from '../../../lib/isMatrixEncryptedMessage';

export const requiresMatrixEdit = (room: IRoom | undefined, message: MatrixMessage) =>
	!!room?.federation?.encryption || isMatrixEncryptedMessage(message) || (room?.federated === true && message.t === 'e2e');

// Only the original event is a valid target, including when a newer revision supplies the displayed text.
export function matrixEditTarget(room: IRoom | undefined, message: MatrixMessage, userId: string | null | undefined): string | undefined {
	const { federation, content } = message;
	if (
		!room?.federated ||
		(room.t !== 'p' && room.t !== 'd') ||
		room._id !== message.rid ||
		!userId ||
		message.u._id !== userId ||
		!federation?.sender ||
		!validMatrixEventId(federation.eventId) ||
		message.t !== 'e2e' ||
		message.e2e !== 'done' ||
		message.matrixText !== true ||
		!message.msg ||
		content?.algorithm !== MEGOLM_ALGORITHM ||
		(message.tmid
			? !matrixThreadTarget(content['m.relates_to'], federation.eventId)
			: content['m.relates_to'] &&
				(content['m.relates_to'].rel_type !== undefined || !matrixReplyTarget(content['m.relates_to'], federation.eventId))) ||
		message._hidden ||
		message.temp ||
		message.matrixMedia !== undefined ||
		message.file ||
		message.files?.length ||
		message.attachments?.length
	) {
		return;
	}
	return federation.eventId;
}
