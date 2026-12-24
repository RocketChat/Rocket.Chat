import type { IMessage, IRoom } from '@rocket.chat/core-typings';

import { isMatrixEncryptedMessage } from '../../../lib/isMatrixEncryptedMessage';

/** External consumers need the message identity, not a copy of the Matrix envelope. */
export function messageForIntegration(message: IMessage): IMessage {
	if (!isMatrixEncryptedMessage(message)) {
		return message;
	}

	const { _id, rid, ts, _updatedAt, u, t } = message;
	return { _id, rid, ts, _updatedAt, u, t, msg: '' };
}

export function roomForIntegration(room: IRoom): IRoom {
	if (!room.lastMessage || !isMatrixEncryptedMessage(room.lastMessage)) {
		return room;
	}

	const { lastMessage: _, ...metadata } = room;
	return metadata;
}
