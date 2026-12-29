import type { IMessage } from '@rocket.chat/core-typings';
import { clientCallbacks } from '@rocket.chat/ui-client';

import { t } from '../../../../lib/i18n';
import { closeUnclosedCodeBlock } from '../../../../lib/utils/closeUnclosedCodeBlock';
import { trim } from '../../../../lib/utils/stringUtils';
import { Messages, Rooms } from '../../../stores';
import { onClientMessageReceived } from '../../onClientMessageReceived';
import { messagesBeingUpserted } from '../../RoomHistoryManager';
import { settings } from '../../settings';
import { dispatchToastMessage } from '../../toast';
import { getUserId, getUser } from '../../user';
import { mapMessageFromApi } from '../../utils/mapMessageFromApi';
import { upsertThreadMessageInCache } from '../../utils/threadMessageUtils';
import type { ChatAPI, ComposerAPI, SubmittedEdit } from '../ChatAPI';
import { afterSendMessageCallback } from './afterSendMessageCallback';
import { processMessageEditing } from './processMessageEditing';
import { processMessageUploads } from './processMessageUploads';
import { processSetReaction } from './processSetReaction';
import { processSlashCommand } from './processSlashCommand';
import { processTooLongMessage } from './processTooLongMessage';

const runOptimisticSendMessage = async (message: Partial<IMessage> & { rid: IMessage['rid']; msg: IMessage['msg'] }): Promise<void> => {
	const uid = getUserId();
	if (!uid || trim(message.msg) === '') {
		return;
	}
	const messageAlreadyExists = message._id && Messages.state.get(message._id);
	if (messageAlreadyExists) {
		dispatchToastMessage({ type: 'error', message: t('Message_Already_Sent') });
		return;
	}
	const user = getUser();
	if (!user?.username) {
		return;
	}

	const room = Rooms.state.get(message.rid);
	if (room?.federated) {
		return;
	}

	const optimistic: IMessage = {
		...(message as IMessage),
		ts: new Date(),
		u: {
			_id: uid,
			username: user.username,
			name: user.name || '',
		},
		temp: true,
		...(settings.peek('Message_Read_Receipt_Enabled') ? { unread: true } : {}),
	};

	const processed = await onClientMessageReceived(optimistic);
	Messages.state.store(processed);

	if (processed.tmid) {
		upsertThreadMessageInCache(processed, processed.rid, processed.tmid);
	}
};

const process = async (chat: ChatAPI, message: IMessage, previewUrls?: string[], isSlashCommandAllowed?: boolean): Promise<void> => {
	// Commands and long texts leave through their own flows, so the room is checked before all of them.
	chat.delivery.assertCanSend(message.rid);

	if (await processSetReaction(chat, message)) {
		return;
	}

	if (await processTooLongMessage(chat, message)) {
		return;
	}

	if (isSlashCommandAllowed && (await processSlashCommand(chat, message))) {
		return;
	}

	if (await processMessageUploads(chat, message)) {
		chat.composer?.clear();
		return;
	}

	message = await chat.delivery.prepare(message);

	if (await processMessageEditing(chat, message, previewUrls)) {
		return;
	}

	chat.composer?.clear();
	await runOptimisticSendMessage(message);

	const sentMessage = await chat.delivery.send(message, previewUrls);

	const isStillPending = Messages.state.some((record) => record._id === message._id && record.temp === true);

	// Clear the optimistic `temp` flag only if the messages stream hasn't already
	// replaced the record. Overwriting with the server response can clobber stream
	// updates that arrive first — e.g. read-receipt-driven `unread: false`, async
	// URL/quote attachments, or E2EE decrypt — leading to stale UI state.
	Messages.state.update(
		(record) => record._id === message._id && record.temp === true,
		({ temp: _, ...record }) => record,
	);

	if (isStillPending && !messagesBeingUpserted.has(message._id)) {
		void clientCallbacks.run('streamNewMessage', mapMessageFromApi(sentMessage));
	}
};

async function clearEmptyEdit(chat: ChatAPI, originalMessage: IMessage, previewUrls?: string[]) {
	try {
		if (await chat.flows.processMessageEditing({ ...originalMessage, msg: '' }, previewUrls)) {
			chat.currentEditingMessage.stop();
			return;
		}

		await chat.currentEditingMessage.reset();
		await chat.flows.requestMessageDeletion(originalMessage);
	} catch (error) {
		dispatchToastMessage({ type: 'error', message: error });
	}
}

function submittedEdit(mid: string | undefined, composer: ComposerAPI | undefined): SubmittedEdit | undefined {
	return mid && composer ? { mid, composer, text: composer.text } : undefined;
}

export const sendMessage = async (
	chat: ChatAPI,
	{
		text,
		tshow,
		previewUrls,
		isSlashCommandAllowed,
		tmid = chat.tmid,
		fromComposer = false,
	}: Parameters<ChatAPI['flows']['sendMessage']>[0],
): Promise<boolean> => {
	if (chat.tmid && chat.tmid !== tmid) return false;
	const mid = chat.currentEditingMessage.getMID();
	if (mid && !chat.composer) return false;
	const submittedText = text;
	const submittedComposer = chat.composer;
	const edit = submittedEdit(mid, submittedComposer);
	const submittedQuotes = submittedComposer?.quotedMessages?.get() ?? [];
	if (!(await chat.data.isSubscribedToRoom())) {
		try {
			await chat.data.joinRoom();
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: error });
			return false;
		}
	}

	chat.readStateManager.clearUnreadMark();

	const uploadsStore = chat.composer?.uploads;

	text = text.trim();
	text = closeUnclosedCodeBlock(text);

	// Uploads wait in the composer while a message is edited, and go with the next new message instead.
	const hasFiles = !mid && !!uploadsStore && uploadsStore.get().length > 0;
	if (!text && !mid && !hasFiles) {
		// Nothing to do
		return false;
	}

	const originalMessage = await chat.delivery.submitDraft(chat, {
		text,
		submittedText,
		composer: submittedComposer,
		quotes: submittedQuotes,
		edit,
		hasFiles,
		tmid,
		tshow,
		fromComposer,
	});
	if (typeof originalMessage === 'boolean') return originalMessage;

	if (text || hasFiles) {
		const message = await chat.data.composeMessage(text, {
			sendToChannel: tshow,
			quotedMessages: chat.composer?.quotedMessages.get() ?? [],
			originalMessage,
		});

		// Preserve encrypted attachments for native re-encryption.
		if (originalMessage?.t === 'e2e' && originalMessage.attachments?.length) {
			message.attachments = originalMessage.attachments;
			message.file = originalMessage.file;
		}

		try {
			// Dismiss quoted messages optimistically — they are already baked into
			// `message` by composeMessage above, so the composer preview must unmount
			// regardless of whether the send request resolves. Keeping it coupled to a
			// resolved request leaves the quote stuck in the composer when the REST call
			// rejects even though the message was already broadcast over the stream.
			chat.composer?.dismissAllQuotedMessages();
			await process(chat, message, previewUrls, isSlashCommandAllowed);
			await afterSendMessageCallback(message, message.rid);
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: error });
		}
		return true;
	}

	if (originalMessage) await clearEmptyEdit(chat, originalMessage, previewUrls);

	return false;
};
