import type { IMessage } from '@rocket.chat/core-typings';
import { clientCallbacks } from '@rocket.chat/ui-client';

import { t } from '../../../../lib/i18n';
import { closeUnclosedCodeBlock } from '../../../../lib/utils/closeUnclosedCodeBlock';
import { trim } from '../../../../lib/utils/stringUtils';
import { Messages, Rooms } from '../../../stores';
import { onClientBeforeSendMessage } from '../../onClientBeforeSendMessage';
import { onClientMessageReceived } from '../../onClientMessageReceived';
import { messagesBeingUpserted } from '../../RoomHistoryManager';
import { sdk } from '../../SDKClient';
import { settings } from '../../settings';
import { dispatchToastMessage } from '../../toast';
import { getUserId, getUser } from '../../user';
import { mapMessageFromApi } from '../../utils/mapMessageFromApi';
import { upsertThreadMessageInCache } from '../../utils/threadMessageUtils';
import type { ChatAPI } from '../ChatAPI';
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

const prepareBeforeSend = async (message: IMessage, isEditing: boolean): Promise<IMessage> => {
	const prepared = (await onClientBeforeSendMessage({ ...message, isEditing })) as IMessage & { isEditing?: boolean };

	// e2e should be a client property only
	delete prepared.e2e;
	delete prepared.isEditing;

	return prepared;
};

type ResolvedCancelledEdit = {
	message: IMessage;
	quoteIds: string[];
	recoveryText: string;
};

const dismissQuotes = (chat: ChatAPI, quoteIds: string[]): void => {
	if (quoteIds.length === 0) {
		return;
	}

	if (chat.composer?.dismissQuotedMessage) {
		quoteIds.forEach((quoteId) => {
			chat.composer?.dismissQuotedMessage(quoteId);
		});
		return;
	}

	chat.composer?.dismissAllQuotedMessages();
};

const abortIfTooLong = async (chat: ChatAPI, { message, quoteIds, recoveryText }: ResolvedCancelledEdit): Promise<boolean> => {
	if (quoteIds.length === 0 || !(await processTooLongMessage(chat, message))) {
		return false;
	}

	if (chat.composer?.text !== '' && chat.composer?.text !== recoveryText) {
		chat.composer?.setText(recoveryText);
	}

	return true;
};

const syncCancelledEditQuotes = async (
	chat: ChatAPI,
	current: IMessage,
	resolveCancelledEdit?: () => Promise<ResolvedCancelledEdit | undefined>,
): Promise<{ message: IMessage; aborted: boolean }> => {
	const resolved = await resolveCancelledEdit?.();
	if (!resolved) {
		return { message: current, aborted: false };
	}

	if (await abortIfTooLong(chat, resolved)) {
		return { message: resolved.message, aborted: true };
	}

	dismissQuotes(chat, resolved.quoteIds);
	return { message: resolved.message, aborted: false };
};

const process = async (
	chat: ChatAPI,
	message: IMessage,
	previewUrls?: string[],
	isSlashCommandAllowed?: boolean,
	resolveCancelledEdit?: () => Promise<ResolvedCancelledEdit | undefined>,
): Promise<IMessage> => {
	if (await processSetReaction(chat, message)) {
		return message;
	}

	if (await processTooLongMessage(chat, message)) {
		return message;
	}

	const preUploadSync = await syncCancelledEditQuotes(chat, message, resolveCancelledEdit);
	message = preUploadSync.message;
	if (preUploadSync.aborted) {
		return message;
	}

	if (isSlashCommandAllowed && !chat.currentEditingMessage.getMID() && (await processSlashCommand(chat, message))) {
		return message;
	}

	if (await processMessageUploads(chat, message)) {
		chat.composer?.clear();
		return message;
	}

	const preSendSync = await syncCancelledEditQuotes(chat, message, resolveCancelledEdit);
	message = preSendSync.message;
	if (preSendSync.aborted) {
		return message;
	}

	message = await prepareBeforeSend(message, Boolean(chat.currentEditingMessage.getMID()));

	if (await processMessageEditing(chat, message, previewUrls)) {
		return message;
	}

	const fallback = await resolveCancelledEdit?.();
	if (fallback) {
		if (await abortIfTooLong(chat, fallback)) {
			return fallback.message;
		}

		message = await prepareBeforeSend(fallback.message, false);
		dismissQuotes(chat, fallback.quoteIds);
	}

	chat.composer?.clear();
	await runOptimisticSendMessage(message);

	const { message: sentMessage } = await sdk.rest.post('/v1/chat.sendMessage', { message, previewUrls });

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

	return message;
};

export const sendMessage = async (
	chat: ChatAPI,
	{
		text,
		tshow,
		previewUrls,
		isSlashCommandAllowed,
	}: { text: string; tshow?: boolean; previewUrls?: string[]; isSlashCommandAllowed?: boolean; tmid?: IMessage['tmid'] },
): Promise<boolean> => {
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
	const mid = chat.currentEditingMessage.getMID();

	// Uploads wait in the composer while a message is edited, and go with the next new message instead.
	const hasFiles = !mid && !!uploadsStore && uploadsStore.get().length > 0;
	if (!text && !mid && !hasFiles) {
		// Nothing to do
		return false;
	}

	if (text || hasFiles) {
		const recoveryText = text;
		let editResolvedAsNewMessage = !mid;
		let message = await chat.data.composeMessage(text, {
			sendToChannel: tshow,
			quotedMessages: mid ? [] : (chat.composer?.quotedMessages.get() ?? []),
			originalMessage: mid ? await chat.data.findMessageByID(mid) : null,
		});

		// When editing an encrypted message with files, preserve the original attachments/files
		// This ensures they're included in the re-encryption process
		if (mid && chat.currentEditingMessage.getMID()) {
			const originalMessage = await chat.data.findMessageByID(mid);

			if (
				originalMessage?.t === 'e2e' &&
				originalMessage.attachments &&
				originalMessage.attachments.length > 0 &&
				chat.currentEditingMessage.getMID()
			) {
				message.attachments = originalMessage.attachments;
				message.file = originalMessage.file;
			}
		}

		const resolveCancelledEdit = async (): Promise<ResolvedCancelledEdit | undefined> => {
			if (editResolvedAsNewMessage || chat.currentEditingMessage.getMID()) {
				return undefined;
			}
			editResolvedAsNewMessage = true;

			const pendingQuotes = chat.composer?.quotedMessages.get() ?? [];
			const recomposed = await chat.data.composeMessage(text, {
				sendToChannel: tshow,
				quotedMessages: pendingQuotes,
				originalMessage: null,
			});

			return {
				message: recomposed,
				quoteIds: pendingQuotes.map(({ _id }) => _id),
				recoveryText,
			};
		};

		try {
			if (editResolvedAsNewMessage) {
				// Dismiss quoted messages optimistically — they are already baked into
				// `message` by composeMessage above, so the composer preview must unmount
				// regardless of whether the send request resolves. Keeping it coupled to a
				// resolved request leaves the quote stuck in the composer when the REST call
				// rejects even though the message was already broadcast over the stream.
				chat.composer?.dismissAllQuotedMessages();
			}
			message = await process(chat, message, previewUrls, isSlashCommandAllowed, resolveCancelledEdit);
			await afterSendMessageCallback(message, message.rid);
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: error });
		}
		return true;
	}

	if (mid) {
		const originalMessage = await chat.data.findMessageByID(mid);

		if (!originalMessage) {
			dispatchToastMessage({ type: 'warning', message: t('Message_not_found') });
			return false;
		}

		try {
			if (await chat.flows.processMessageEditing({ ...originalMessage, msg: '' }, previewUrls)) {
				chat.currentEditingMessage.stop();
				return false;
			}

			await chat.currentEditingMessage.reset();
			await chat.flows.requestMessageDeletion(originalMessage);
			return false;
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: error });
		}
	}

	return false;
};
