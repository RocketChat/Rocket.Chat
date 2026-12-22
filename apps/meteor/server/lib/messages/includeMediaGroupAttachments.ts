import type { IMessage } from '@rocket.chat/core-typings';
import { Messages } from '@rocket.chat/models';

/** Gives the main message of each media group the attachments of its files, for when it is shown away from them. */
export const includeMediaGroupAttachments = async (messages: IMessage[]): Promise<IMessage[]> => {
	const mainMessageIds = messages.filter(({ mediaGroupType }) => mediaGroupType).map(({ _id }) => _id);
	if (!mainMessageIds.length) {
		return messages;
	}

	const files = await Messages.findVisibleFilesByMediaGroupIds(mainMessageIds).toArray();

	return messages.map((message) => {
		const attachments = files.filter(({ mediaGroupId }) => mediaGroupId === message._id).flatMap(({ attachments = [] }) => attachments);
		return attachments.length ? { ...message, attachments: [...(message.attachments ?? []), ...attachments] } : message;
	});
};
