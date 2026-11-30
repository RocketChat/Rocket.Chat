import type { IMessage } from '@rocket.chat/core-typings';
import { MessageTypes } from '@rocket.chat/message-types';

import { dispatchToastMessage } from '../../toast';
import type { ChatAPI } from '../ChatAPI';

export const processMessageEditing = async (
	chat: ChatAPI,
	message: Pick<IMessage, '_id' | 't'> & Partial<Omit<IMessage, '_id' | 't'>>,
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

	let updated = false;
	try {
		chat.composer?.clear();
		await chat.data.updateMessage({ ...message, _id: mid }, previewUrls);
		updated = true;
	} catch (error) {
		dispatchToastMessage({ type: 'error', message: error });
	}

	const isSameEdit = chat.currentEditingMessage.getMID() === mid;
	if (updated) {
		if (isSameEdit) {
			await chat.currentEditingMessage.stop();
		}
		await chat.data.discardDraft(mid);
		if (isSameEdit) {
			await chat.data.discardDraft(undefined);
		}
		return true;
	}

	if (isSameEdit) {
		const roomDraft = await chat.data.getDraft(undefined);
		await chat.currentEditingMessage.stop();
		if (roomDraft) {
			chat.composer?.setText(roomDraft);
		}
		await chat.data.discardDraft(undefined);
	}

	return true;
};
