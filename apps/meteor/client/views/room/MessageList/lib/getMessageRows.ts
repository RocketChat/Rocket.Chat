import type { IMessage } from '@rocket.chat/core-typings';
import { isThreadMessage } from '@rocket.chat/core-typings';
import { MessageTypes } from '@rocket.chat/message-types';

import { isMessageNewDay } from './isMessageNewDay';
import { isMessageSequential } from './isMessageSequential';

export type MessageRow = {
	message: IMessage;
	sequential: boolean;
	newDay: boolean;
	showUnreadDivider: boolean;
	system: boolean;
	visible: boolean;
};

export const getMessageRows = (
	messages: IMessage[],
	{ groupingPeriod, firstUnreadMessageId }: { groupingPeriod: number; firstUnreadMessageId: IMessage['_id'] | undefined },
): MessageRow[] =>
	messages.map((message, index) => {
		const previous = messages[index - 1];
		const system = MessageTypes.isSystemMessage(message);

		return {
			message,
			sequential: isMessageSequential(message, previous, groupingPeriod),
			newDay: isMessageNewDay(message, previous),
			showUnreadDivider: firstUnreadMessageId === message._id,
			system,
			visible: !isThreadMessage(message) && !system,
		};
	});
