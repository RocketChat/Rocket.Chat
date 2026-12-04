import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { isReadableBy, Messages } from '@rocket.chat/models';

import { getMessageReader } from '../../hooks/messages/messageReader';
import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';

export const getSingleMessage = async (userId: string, mid: IMessage['_id']): Promise<IMessage | null> => {
	const msg = await Messages.findOneById(mid);

	if (!msg?.rid) {
		return null;
	}

	if (!(await canAccessRoomIdAsync(msg.rid, userId))) {
		throw new ClientSafeError('error-not-allowed', 'Not allowed', { method: 'getSingleMessage' });
	}

	if (!isReadableBy(msg, await getMessageReader(userId))) {
		return null;
	}

	return msg;
};
