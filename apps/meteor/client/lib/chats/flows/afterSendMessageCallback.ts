import type { IMessage } from '@rocket.chat/core-typings';
import { clientCallbacks } from '@rocket.chat/ui-client';

import { Rooms } from '../../../stores';
import type { ChatAPI } from '../ChatAPI';

export const afterSendMessageCallback = async (chat: ChatAPI, message: IMessage) => {
	const user = chat.services.getUser();
	const room = Rooms.state.get(message.rid);

	if (!room || !user) {
		return;
	}

	const processedMessage = {
		...message,
		u: {
			_id: user?._id,
			username: user?.username,
			name: user?.name || '',
		},
	};
	await clientCallbacks.run('afterSaveMessage', processedMessage, { room, user });
};
