import type { IMessage } from '@rocket.chat/core-typings';

import { roomCoordinator } from '../../rooms/roomCoordinator';
import type { ChatAPI } from '../ChatAPI';

export const replyBroadcast = async (chat: ChatAPI, message: IMessage) => {
	const { msg: _, ...searchParameters } = chat.services.router.getSearchParameters();
	roomCoordinator.openRouteLink(
		'd',
		{ name: message.u.username },
		{
			...searchParameters,
			reply: message._id,
		},
	);
};
