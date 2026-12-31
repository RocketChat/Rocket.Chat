import type { IMessage } from '@rocket.chat/core-typings';
import { MessageTypes } from '@rocket.chat/message-types';

import { dispatchToastMessage } from '../../toast';
import type { ChatAPI } from '../ChatAPI';

export const processMessageEditing = async (
	chat: ChatAPI,
	message: Pick<IMessage, '_id' | 'rid' | 't'> & Partial<Omit<IMessage, '_id' | 'rid' | 't'>>,
	previewUrls?: string[],
): Promise<boolean> => {
	const mid = chat.currentEditingMessage.getMID();
	if (!mid) {
		return false;
	}

	if (MessageTypes.isSystemMessage(message)) {
		return false;
	}

	if (!message.msg && !message.attachments?.length && !message.content) {
		return false;
	}

	chat.delivery.assertCanSend(message.rid);

	try {
		chat.composer?.clear();
		await chat.data.updateMessage({ ...message, _id: mid }, previewUrls);
		await chat.currentEditingMessage.finish(mid);
	} catch (error) {
		dispatchToastMessage({ type: 'error', message: error });
		// Another edit started meanwhile stays open.
		if (chat.currentEditingMessage.getMID() === mid) {
			await chat.currentEditingMessage.stop();
		}
	}

	return true;
};
