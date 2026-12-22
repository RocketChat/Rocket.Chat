import type { IMessage } from '@rocket.chat/core-typings';

import { Messages } from '../../stores';

/** Gives the main message of a media group the attachments of its files, as far as they are loaded, for quoting it. */
export const includeLoadedMediaGroupAttachments = <TMessage extends IMessage>(message: TMessage): TMessage => {
	if (!message.mediaGroupType) {
		return message;
	}

	const attachments = Messages.state
		.filter((record) => record.mediaGroupId === message._id && record.u._id === message.u._id && record._hidden !== true)
		.sort((a, b) => a.ts.getTime() - b.ts.getTime())
		.flatMap(({ attachments = [] }) => attachments);

	return { ...message, attachments: [...(message.attachments ?? []), ...attachments] };
};
