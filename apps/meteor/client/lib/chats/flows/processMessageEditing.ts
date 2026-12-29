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

	const sessionId = chat.currentEditingMessage.getSessionId?.();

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

	const isSameSession = sessionId === undefined || chat.currentEditingMessage.getSessionId?.() === sessionId;
	const isSameEdit = chat.currentEditingMessage.getMID() === mid && isSameSession;
	if (updated) {
		if (isSameEdit) {
			await chat.currentEditingMessage.stop();
			await chat.data.discardDraft(mid);
			await chat.data.discardDraft(undefined);
			return true;
		}
		if (chat.currentEditingMessage.getMID() !== mid) {
			await chat.data.discardDraft(mid);
		}
		return true;
	}

	if (isSameEdit) {
		const roomDraft = await chat.data.getDraft(undefined);
		const hasComposerInput = Boolean(chat.composer?.text);
		if (message.msg) {
			await chat.data.saveDraft(mid, message.msg);
		}
		await chat.currentEditingMessage.stop();
		if (roomDraft && !hasComposerInput) {
			chat.composer?.setText(roomDraft);
		}
		await chat.data.discardDraft(undefined);
	}

	return true;
};
