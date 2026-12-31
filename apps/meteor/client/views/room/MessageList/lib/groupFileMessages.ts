import type { IMessage } from '@rocket.chat/core-typings';
import { isDiscussionMessage, isFileAttachment, isThreadMainMessage } from '@rocket.chat/core-typings';
import { MessageTypes } from '@rocket.chat/message-types';

export type GroupedMessage<TMessage extends IMessage = IMessage> = {
	/** The message shown in the list. */
	message: TMessage;
	/** The message shown right before it. */
	previous: TMessage | undefined;
	/** The files sent with `message`, shown as part of it, in the order sent. */
	files: TMessage[];
};

/** A file with a text, a thread or a discussion of its own is shown on its own, since a group has no place for those. */
const isGroupableFileMessage = (message: IMessage): boolean => {
	if (MessageTypes.isSystemMessage(message) || message.msg || message.e2e === 'pending') {
		return false;
	}

	if (isThreadMainMessage(message) || isDiscussionMessage(message)) {
		return false;
	}

	return !!message.attachments?.length && message.attachments.every((attachment) => isFileAttachment(attachment));
};

const isMainMessage = (message: IMessage): boolean => !!message.mediaGroupType && !MessageTypes.isSystemMessage(message);

/** Shows the files of each media group with its main message. A file whose main message is not listed is shown on its own. */
export const groupFileMessages = <TMessage extends IMessage>(messages: TMessage[]): GroupedMessage<TMessage>[] => {
	const mainMessages = new Map(messages.filter(isMainMessage).map((message) => [message._id, message]));

	const getMainMessage = (message: TMessage): TMessage | undefined => {
		const mainMessage = message.mediaGroupId ? mainMessages.get(message.mediaGroupId) : undefined;
		return mainMessage?.u._id === message.u._id && isGroupableFileMessage(message) ? mainMessage : undefined;
	};

	const filesByMainMessageId = new Map<IMessage['_id'], TMessage[]>();
	const listed: TMessage[] = [];

	for (const message of messages) {
		const mainMessage = getMainMessage(message);
		if (!mainMessage) {
			listed.push(message);
			continue;
		}
		filesByMainMessageId.set(mainMessage._id, [...(filesByMainMessageId.get(mainMessage._id) ?? []), message]);
	}

	return listed.map((message, index) => ({
		message,
		previous: listed[index - 1],
		files: filesByMainMessageId.get(message._id) ?? [],
	}));
};

export const getMessageIndexById = (groupedMessages: GroupedMessage[]): Map<IMessage['_id'], number> =>
	new Map(groupedMessages.flatMap(({ message, files }, index) => [message, ...files].map(({ _id }) => [_id, index] as const)));
