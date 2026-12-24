import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { Random } from '@rocket.chat/random';
import { clientCallbacks } from '@rocket.chat/ui-client';

import { t } from '../../../../lib/i18n';
import { isMatrixEncryptedMessage } from '../../../../lib/isMatrixEncryptedMessage';
import { closeUnclosedCodeBlock } from '../../../../lib/utils/closeUnclosedCodeBlock';
import { trim } from '../../../../lib/utils/stringUtils';
import { Messages, Rooms } from '../../../stores';
import {
	captureMatrixLogin,
	isPrivateMatrixRoom,
	matrixEditReceipt,
	resolveMatrixRoom,
	sendMatrixAttachment,
	sendMatrixEdit,
	sendMatrixText,
	type MatrixRoomContext,
} from '../../e2ee/matrix/MatrixClient';
import { MatrixDirectoryUnavailableError, MatrixRoomKeyDeniedError, matrixSendLabel } from '../../e2ee/matrix/MatrixFailures';
import { MatrixOutboxStorageError } from '../../e2ee/matrix/MatrixOutboxTransport';
import { matrixThreadTarget } from '../../e2ee/matrix/MatrixThread';
import { onClientBeforeSendMessage } from '../../onClientBeforeSendMessage';
import { onClientMessageReceived } from '../../onClientMessageReceived';
import { messagesBeingUpserted } from '../../RoomHistoryManager';
import { sdk } from '../../SDKClient';
import { settings } from '../../settings';
import { dispatchToastMessage } from '../../toast';
import { getUserId, getUser } from '../../user';
import { mapMessageFromApi } from '../../utils/mapMessageFromApi';
import { upsertThreadMessageInCache } from '../../utils/threadMessageUtils';
import type { ChatAPI, ComposerAPI, SubmittedEdit } from '../ChatAPI';
import { matrixEditTarget, requiresMatrixEdit } from '../matrixEdit';
import { enqueueMatrixText } from '../matrixOutbox';
import { getMatrixNotice, setMatrixNotice } from '../matrixSendWait';
import type { Upload } from '../Upload';
import { afterSendMessageCallback } from './afterSendMessageCallback';
import { MatrixDraft, MatrixSendStopped } from './MatrixDraft';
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
	const mid = chat.currentEditingMessage.getMID();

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

	message = (await onClientBeforeSendMessage({ ...message, isEditing: !!mid })) as IMessage & { isEditing?: boolean };

	// e2e should be a client property only
	delete message.e2e;
	delete (message as IMessage & { isEditing?: boolean }).isEditing;

	if (await processMessageEditing(chat, message, previewUrls)) {
		return;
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
};

class MatrixActionError extends Error {}

const unavailableInMatrix = (action: string) => new MatrixActionError(t('Action_not_available_encrypted_content', { action }));
const sending = new WeakSet<ChatAPI>();

async function sendMatrixFiles(
	chat: ChatAPI,
	composer: ComposerAPI,
	matrix: MatrixRoomContext,
	files: readonly Upload[],
	message: IMessage,
	draft: MatrixDraft,
) {
	const store = composer.uploads;
	if (!files.length || files.some((upload) => !upload.matrix || upload.error || upload.restored)) {
		throw unavailableInMatrix(t('Upload_file'));
	}
	if (store.getProcessingUploads()) return false;
	store.setProcessingUploads(true);
	try {
		// Only the final file carries the draft, so a partial retry cannot duplicate the caption or reply.
		const { attempt } = matrix;
		const replyTo = attempt?.replyTo;
		for (const upload of files) {
			if (!upload.matrix || chat.composer !== composer || !store.get().includes(upload)) return false;
			const last = upload === files.at(-1);
			if (attempt) attempt.replyTo = last ? replyTo : undefined;
			const caption = (last && message.msg) || upload.altText || '';
			await sendMatrixAttachment(matrix, upload === files[0] ? message._id : Random.id(), caption, composer, {
				id: upload.id,
				file: upload.file,
				voice: upload.matrix.voice,
			});
			draft.acceptedFile();
			store.removeUpload(upload.id);
		}
		return true;
	} finally {
		store.setProcessingUploads(false);
	}
}

async function checkEditThread(room: IRoom, matrix: MatrixRoomContext, draft: MatrixDraft, original: IMessage) {
	const thread = matrix.attempt?.thread;
	if (!original.tmid) {
		if (thread && original._id !== thread.tmid) throw unavailableInMatrix(t('Edit'));
		return;
	}
	if (!thread) await draft.bindThread(room, original.tmid, false);
	const parent = matrix.attempt?.thread;
	if (
		!parent ||
		parent.tmid !== original.tmid ||
		original.content?.algorithm !== 'm.megolm.v1.aes-sha2' ||
		!original.federation ||
		matrixThreadTarget(original.content['m.relates_to'], original.federation.eventId) !== parent.root
	) {
		throw unavailableInMatrix(t('Edit'));
	}
}

async function findSubmittedMessage(chat: ChatAPI, mid: string) {
	const found = await chat.data.findMessageByID(mid);
	if (!found || found._id !== mid) throw new MatrixActionError(t('Message_not_found'));
	if (found.content?.algorithm === 'm.megolm.v1.aes-sha2' && found.e2e !== 'done') return onClientMessageReceived(found);
	return found;
}

function checkClearDraft(
	room: IRoom,
	original: IMessage | null,
	files: readonly Upload[] | undefined,
	tmid: string | undefined,
	clear: boolean,
) {
	if (tmid !== undefined && (!clear || Messages.state.get(tmid)?.content?.algorithm === 'm.megolm.v1.aes-sha2')) {
		throw new MatrixActionError(t('Federation_Matrix_Thread_unavailable'));
	}
	if (original && requiresMatrixEdit(room, original)) throw unavailableInMatrix(t('Edit'));
	if (files?.some((upload) => upload.matrix)) throw unavailableInMatrix(t('Upload_file'));
}

async function submitMatrixEdit(
	chat: ChatAPI,
	room: IRoom,
	matrix: MatrixRoomContext,
	original: IMessage,
	edit: SubmittedEdit,
	text: string,
) {
	const target = matrixEditTarget(room, original, getUserId());
	if (
		!target ||
		original.federation?.sender !== matrix.userId ||
		!text ||
		edit.composer.quotedMessages.get().length ||
		!(await chat.data.canUpdateMessage(original))
	) {
		throw unavailableInMatrix(t('Edit'));
	}
	if (edit.composer !== chat.composer || edit.mid !== chat.currentEditingMessage.getMID()) return false;
	const current = () =>
		chat.composer === edit.composer && chat.currentEditingMessage.getMID() === edit.mid && edit.composer.text === edit.text;
	let preview: { type: 'posting'; original: IMessage; sessionId: string; ciphertext: string } | undefined;
	if (matrix.attempt) {
		matrix.attempt.onEditPost = (sessionId, ciphertext) => {
			if (!current()) return;
			preview = { type: 'posting', original, sessionId, ciphertext };
			setMatrixNotice(chat, preview);
		};
	}
	try {
		await sendMatrixEdit(matrix, Random.id(), text, target, edit.composer);
	} catch (error) {
		const receipt = matrixEditReceipt(edit.composer, edit.mid, target, matrix.userId);
		if (!receipt || !preview) throw error;
		if (current() && getMatrixNotice(chat) === preview) {
			const check = async () => {
				if (!current() || !(await receipt()) || !current()) return false;
				const notice = getMatrixNotice(chat);
				if (notice?.type !== 'edit' || notice.check !== check) return false;
				setMatrixNotice(chat);
				await chat.currentEditingMessage.stop(edit);
				return true;
			};
			setMatrixNotice(chat, { ...preview, type: 'edit', check });
		}
		return false;
	} finally {
		if (preview && getMatrixNotice(chat) === preview) setMatrixNotice(chat);
	}
	await chat.currentEditingMessage.stop(edit);
	return true;
}

function clearSubmittedDraft(
	chat: ChatAPI,
	composer: ComposerAPI | undefined,
	originalText: string | undefined,
	quotedMessages: IMessage[],
) {
	if (!composer || composer !== chat.composer || composer.text !== originalText) return;
	const quotes = composer.quotedMessages.get();
	if (quotes.length !== quotedMessages.length || quotes.some((quote, index) => quote._id !== quotedMessages[index]._id)) return;
	composer.dismissAllQuotedMessages();
	composer.clear();
}

function deliveryError(error: unknown) {
	if (error instanceof MatrixOutboxStorageError) return 'Federation_Matrix_Outbox_storage';
	if (error instanceof MatrixSendStopped) {
		if (error.reason === 'recipients') return 'Federation_Matrix_Outbox_recipients';
		if (error.reason === 'timeout') return 'Federation_Matrix_Send_timeout';
		return 'Federation_Matrix_Send_stopped';
	}
	return error instanceof MatrixActionError ? error.message : matrixSendLabel(error);
}

// The submitted text and its reply destination belong to this send, not to the next draft in the same composer.
async function queueComposerText(
	chat: ChatAPI,
	room: IRoom,
	composer: ComposerAPI,
	submitted: string,
	text: string,
	quotes: IMessage[],
	tmid: string | undefined,
	tshow: boolean | undefined,
) {
	const uid = getUserId();
	const login = captureMatrixLogin();
	const message = await chat.data.composeMessage(text, { quotedMessages: [], sendToChannel: tshow });
	if (
		!uid ||
		!login() ||
		chat.composer !== composer ||
		composer.text !== submitted ||
		chat.currentEditingMessage.getMID() ||
		composer.uploads.get().length ||
		message.rid !== room._id ||
		message.tmid !== tmid
	)
		return false;
	const current = composer.quotedMessages.get();
	if (current.length !== quotes.length || current[0] !== quotes[0]) return false;
	const { _id: id, rid, msg } = message;
	const [quote] = quotes;
	enqueueMatrixText(
		{ id, rid, uid, text: msg, tmid, tshow },
		async (delivery, turn) => {
			const check = () => {
				const latest = Rooms.state.get(rid);
				if (
					!delivery.current() ||
					!login() ||
					uid !== getUserId() ||
					!latest ||
					!isPrivateMatrixRoom(latest) ||
					latest.encrypted ||
					latest.federation?.mrid !== room.federation?.mrid ||
					latest.federation?.encryption?.algorithm !== room.federation?.encryption?.algorithm
				) {
					throw new MatrixSendStopped();
				}
			};
			check();
			const draft = new MatrixDraft(chat, msg, undefined, delivery);
			if (tmid && (await draft.bindThread(room, tmid, !!tshow)) !== 'encrypted')
				throw new MatrixActionError('Federation_Matrix_Thread_unavailable');
			if (quote && !(await draft.bindReply(room, quote))) throw new MatrixActionError('Federation_Matrix_Quote_unavailable');
			await draft.run(room, async (matrix) => {
				await turn;
				check();
				if (!matrix?.attempt) throw new MatrixSendStopped();
				matrix.attempt.checkText = check;
				matrix.attempt.delivery = delivery;
				try {
					await sendMatrixText(matrix, id, msg);
				} catch (error) {
					if (!(error instanceof MatrixRoomKeyDeniedError)) throw error;
					// A denial alone does not prove a change. This lookup must never restart the send.
					check();
					const lookup = resolveMatrixRoom(room).catch((cause: unknown) => {
						if (cause instanceof MatrixDirectoryUnavailableError) throw error;
						throw cause;
					});
					const { recovery } = matrix.attempt;
					const fresh = await (recovery ? Promise.race([lookup, recovery.stopped]) : lookup);
					check();
					if (fresh && fresh.userId === matrix.userId && fresh.deviceId === matrix.deviceId && fresh.audience !== matrix.audience) {
						throw new MatrixSendStopped('recipients');
					}
					throw error;
				}
			});
		},
		deliveryError,
	);
	clearSubmittedDraft(chat, composer, submitted, quotes);
	return true;
}

function canQueueText(room: IRoom, text: string, quotes: IMessage[]) {
	return (
		!text.startsWith('/') && quotes.length <= 1 && !room.encrypted && room.federation?.encryption?.algorithm === 'm.megolm.v1.aes-sha2'
	);
}

// Only a clear or native draft may return its original message (null for a new send) to the ordinary composer.
async function sendMatrixDraft(
	chat: ChatAPI,
	text: string,
	edit: SubmittedEdit | undefined,
	hasFiles: boolean,
	tmid: string | undefined,
	tshow: boolean | undefined,
	submittedText: string,
	submittedComposer: ComposerAPI | undefined,
	submittedQuotes: IMessage[],
	fromComposer: boolean,
): Promise<boolean | IMessage | null> {
	const { composer } = chat;
	const mid = edit?.mid;
	const originalText = composer?.text;
	let locked = false;
	try {
		const room = await chat.data.getRoom();
		let draft: MatrixDraft | undefined;
		if (isPrivateMatrixRoom(room)) {
			if (sending.has(chat) || composer !== submittedComposer || getMatrixNotice(chat)?.type === 'edit') return false;
			if (fromComposer && composer && !mid && !hasFiles && canQueueText(room, text, submittedQuotes)) {
				return await queueComposerText(chat, room, composer, submittedText, text, submittedQuotes, tmid, tshow);
			}
			sending.add(chat);
			setMatrixNotice(chat);
			locked = true;
			draft = new MatrixDraft(chat, submittedText, mid);
		}
		const destination = tmid !== undefined && draft ? await draft.bindThread(room, tmid, !!tshow) : undefined;
		const submit = async (matrix?: MatrixRoomContext) => {
			const files = hasFiles ? composer?.uploads.get() : undefined;
			const original = mid ? await findSubmittedMessage(chat, mid) : null;
			if (mid !== chat.currentEditingMessage.getMID() || composer !== chat.composer) return false;
			if (!matrix) {
				if (submittedQuotes.some(isMatrixEncryptedMessage) || composer?.quotedMessages?.get().some(isMatrixEncryptedMessage)) {
					throw new MatrixActionError(t('Federation_Matrix_Quote_unavailable'));
				}
				checkClearDraft(room, original, files, tmid, !draft || destination === 'clear');
				return original;
			}

			if (!draft) throw new MatrixSendStopped();
			const thread = matrix.attempt?.thread;
			if (tmid !== undefined && (!thread || !thread.current())) throw new MatrixActionError(t('Federation_Matrix_Thread_unavailable'));
			if (text.startsWith('/')) throw unavailableInMatrix(t('Commands'));

			if (edit && original) {
				await checkEditThread(room, matrix, draft, original);
				draft.checkOriginal(original);
				return submitMatrixEdit(chat, room, matrix, original, edit, text);
			}

			if (submittedQuotes.length > 1) throw new MatrixActionError(t('Federation_Matrix_Quote_single'));
			const [quote] = submittedQuotes;
			if (quote ? !(await draft.bindReply(room, quote)) : composer?.quotedMessages.get().length) {
				throw new MatrixActionError(t('Federation_Matrix_Quote_unavailable'));
			}
			const message = await chat.data.composeMessage(text, { quotedMessages: [], sendToChannel: tshow });
			if (message.tmid !== tmid || message.rid !== matrix.rid) throw new MatrixSendStopped();
			if (hasFiles) {
				if (!composer || !files || !(await sendMatrixFiles(chat, composer, matrix, files, message, draft))) return false;
			} else {
				await sendMatrixText(matrix, message._id, message.msg, composer ?? chat);
			}
			clearSubmittedDraft(chat, composer, originalText, submittedQuotes);
			return true;
		};
		return await (draft ? draft.run(room, submit) : submit(await resolveMatrixRoom(room)));
	} catch (error) {
		const stopped = error instanceof MatrixSendStopped;
		const reason = stopped ? error.reason : undefined;
		if (reason === 'cancelled') return false;
		const label = stopped ? 'Federation_Matrix_Send_stopped' : matrixSendLabel(error);
		if (locked && chat.composer === submittedComposer && submittedComposer?.text === originalText) {
			if (stopped) setMatrixNotice(chat, { type: 'stopped', reason });
			else if (label === 'Federation_Matrix_Send_failed' && !(error instanceof MatrixActionError))
				setMatrixNotice(chat, { type: 'unavailable' });
		}
		dispatchToastMessage({ type: 'error', message: error instanceof MatrixActionError ? error.message : t(label) });
		return false;
	} finally {
		if (locked) sending.delete(chat);
	}
}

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

	const originalMessage = await sendMatrixDraft(
		chat,
		text,
		edit,
		hasFiles,
		tmid,
		tshow,
		submittedText,
		submittedComposer,
		submittedQuotes,
		fromComposer,
	);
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
