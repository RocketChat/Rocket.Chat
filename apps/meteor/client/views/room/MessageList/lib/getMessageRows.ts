import type { IMessage } from '@rocket.chat/core-typings';
import { isThreadMessage } from '@rocket.chat/core-typings';
import { MessageTypes } from '@rocket.chat/message-types';

import type { MatrixGap } from './groupMatrixHistory';
import { isMessageNewDay } from './isMessageNewDay';
import { isMessageSequential } from './isMessageSequential';

export type MessageRow = {
	message: IMessage;
	gap?: MatrixGap;
	sequential: boolean;
	newDay: boolean;
	showUnreadDivider: boolean;
	system: boolean;
	visible: boolean;
};

export const getMessageRows = (
	messages: IMessage[],
	{
		groupingPeriod,
		firstUnreadMessageId,
		gaps,
	}: {
		groupingPeriod: number;
		firstUnreadMessageId: IMessage['_id'] | undefined;
		/** By the index of the message that stands for the hidden ones. */
		gaps?: ReadonlyMap<number, MatrixGap>;
	},
): MessageRow[] =>
	messages.map((message, index) => {
		const previous = messages[index - 1];
		const gap = gaps?.get(index);
		const system = MessageTypes.isSystemMessage(message);

		return {
			message,
			gap,
			sequential: !gap && !gaps?.has(index - 1) && isMessageSequential(message, previous, groupingPeriod),
			newDay: isMessageNewDay(message, previous),
			showUnreadDivider: firstUnreadMessageId === message._id,
			system,
			visible: !isThreadMessage(message) && !system,
		};
	});
