import type { IMessage } from '@rocket.chat/core-typings';
import { isDiscussionMessage, isEditedMessage, isFileAttachment, isThreadMainMessage } from '@rocket.chat/core-typings';
import { MessageTypes } from '@rocket.chat/message-types';
import { differenceInSeconds } from 'date-fns/differenceInSeconds';

import { isMessageNewDay } from './isMessageNewDay';

export type GroupedMessage = {
	/** The message shown in the list: it carries the divider, the header and the identity of its file group, if any. */
	message: IMessage;
	/** The message rendered right before it. */
	previous: IMessage | undefined;
	/** `message` and the files grouped under it, in order. More than one means a file group. */
	group: IMessage[];
};

export type GroupFileMessagesOptions = {
	groupingPeriod: number;
	/** A file group never spans the unread divider. */
	firstUnreadMessageId?: IMessage['_id'];
	ignoredUserIds?: string[];
};

/** A file with a description is shown on its own, since a group has no place for that text. */
export const isGroupableFileMessage = (message: IMessage): boolean => {
	if (MessageTypes.isSystemMessage(message) || message.tmid || message.private || message.temp || message.e2e === 'pending') {
		return false;
	}

	if (isThreadMainMessage(message) || isDiscussionMessage(message) || message.pinned || isEditedMessage(message)) {
		return false;
	}

	if (message.blocks?.length || message.location || message.actionLinks?.length || message.urls?.length) {
		return false;
	}

	const attachments = message.attachments ?? [];

	return (message.files?.length ?? 0) > 0 && attachments.length > 0 && attachments.every((attachment) => isFileAttachment(attachment) && !attachment.description);
};

export const continuesFileGroup = (
	current: IMessage,
	previous: IMessage,
	{ groupingPeriod, firstUnreadMessageId, ignoredUserIds }: GroupFileMessagesOptions,
): boolean =>
	isGroupableFileMessage(current) &&
	isGroupableFileMessage(previous) &&
	!current.msg &&
	current._id !== firstUnreadMessageId &&
	current.u._id === previous.u._id &&
	current.alias === previous.alias &&
	!ignoredUserIds?.includes(current.u._id) &&
	differenceInSeconds(current.ts, previous.ts) < groupingPeriod &&
	!isMessageNewDay(current, previous);

export const groupFileMessages = (messages: IMessage[], options: GroupFileMessagesOptions): GroupedMessage[] =>
	messages.reduce<GroupedMessage[]>((groupedMessages, message, index) => {
		const previous = messages[index - 1];
		const last = groupedMessages.at(-1);

		if (last && previous && continuesFileGroup(message, previous, options)) {
			last.group.push(message);
			return groupedMessages;
		}

		groupedMessages.push({ message, previous, group: [message] });
		return groupedMessages;
	}, []);

export const getMessageIndexById = (groupedMessages: GroupedMessage[]): Map<IMessage['_id'], number> =>
	new Map(groupedMessages.flatMap(({ group }, index) => group.map((message) => [message._id, index] as const)));
