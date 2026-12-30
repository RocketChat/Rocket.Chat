import type { DeepWritable, IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { isVideoConfMessage } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import type { IActionManager } from '@rocket.chat/ui-contexts';

import { setHighlightMessage } from '../views/room/MessageList/providers/messageHighlightSubscription';
import type { ChatAPI, ComposerEditor, DataAPI, MessageDelivery, QuotedMessagesAPI, UploadsAPI } from './chats/ChatAPI';
import type { ChatServices } from './chats/ChatServices';
import { createDataAPI } from './chats/data';
import { createMessageDelivery } from './chats/delivery';
import { processMessageEditing } from './chats/flows/processMessageEditing';
import { processMessageUploads } from './chats/flows/processMessageUploads';
import { processSetReaction } from './chats/flows/processSetReaction';
import { processSlashCommand } from './chats/flows/processSlashCommand';
import { processTooLongMessage } from './chats/flows/processTooLongMessage';
import { replyBroadcast } from './chats/flows/replyBroadcast';
import { requestMessageDeletion } from './chats/flows/requestMessageDeletion';
import { sendMessage } from './chats/flows/sendMessage';
import { uploadFiles } from './chats/flows/uploadFiles';
import { createQuotedMessagesAPI } from './chats/quotedMessages';
import { ReadStateManager } from './chats/readStateManager';
import { createUploadsAPI } from './chats/uploads';
import { CurrentEditingMessage } from './CurrentEditingMessage';
import { UserAction } from './UserAction';

export class ChatMessages implements ChatAPI {
	public uid: string | undefined;

	public services: ChatServices;

	public tmid?: IMessage['_id'];

	public composer: ComposerEditor | undefined;

	private composerEvents = new Emitter<{ change: void }>();

	public setComposerEditor = (composer?: ComposerEditor): void => {
		this.composer?.release();
		this.composer = composer;
		this.composerEvents.emit('change');
	};

	public subscribeToComposer = (callback: () => void): (() => void) => this.composerEvents.on('change', callback);

	public quotedMessages: QuotedMessagesAPI;

	private rid: IRoom['_id'];

	private uploadsStore?: UploadsAPI;

	// Created on first use, as it is kept in memory for its room from then on.
	public get uploads(): UploadsAPI {
		this.uploadsStore ??= createUploadsAPI({ rid: this.rid, tmid: this.tmid });
		return this.uploadsStore;
	}

	public data: DataAPI;

	public delivery: MessageDelivery;

	public currentEditingMessage: CurrentEditingMessage;

	public readStateManager: ReadStateManager;

	public ActionManager: any;

	public emojiPicker: {
		open(el: Element, cb: (emoji: string) => void, onClose?: () => void): void;
		close(): void;
	};

	public action: {
		start(action: 'typing'): Promise<void> | void;
		stop(action: 'typing' | 'recording' | 'uploading' | 'playing'): Promise<void> | void;
		performContinuously(action: 'recording' | 'uploading' | 'playing'): Promise<void> | void;
	};

	public messageEditing: ChatAPI['messageEditing'] = {
		toPreviousMessage: async () => {
			if (!this.composer) {
				return;
			}

			const mid = this.currentEditingMessage.getMID();

			if (!mid) {
				let lastMessage = await this.data.findPreviousOwnMessage();

				// Videoconf messages should not be edited
				if (lastMessage && isVideoConfMessage(lastMessage)) {
					lastMessage = await this.data.findPreviousOwnMessage(lastMessage);
				}

				if (lastMessage) {
					await this.data.saveDraft(undefined, this.composer.text);
					await this.messageEditing.editMessage(lastMessage);
				}

				return;
			}

			const currentMessage = await this.data.findMessageByID(mid);
			let previousMessage = currentMessage ? await this.data.findPreviousOwnMessage(currentMessage) : undefined;

			// Videoconf messages should not be edited
			if (previousMessage && isVideoConfMessage(previousMessage)) {
				previousMessage = await this.data.findPreviousOwnMessage(previousMessage);
			}

			if (previousMessage) {
				await this.messageEditing.editMessage(previousMessage);
				return;
			}

			await this.currentEditingMessage.cancel();
			await this.currentEditingMessage.stop();
		},
		toNextMessage: async () => {
			const mid = this.currentEditingMessage.getMID();

			if (!this.composer || !mid) {
				return;
			}

			const currentMessage = await this.data.findMessageByID(mid);
			let nextMessage = currentMessage ? await this.data.findNextOwnMessage(currentMessage) : undefined;

			// Videoconf messages should not be edited
			if (nextMessage && isVideoConfMessage(nextMessage)) {
				nextMessage = await this.data.findNextOwnMessage(nextMessage);
			}

			if (nextMessage) {
				await this.messageEditing.editMessage(nextMessage, { cursorAtStart: true });
				return;
			}

			await this.currentEditingMessage.cancel();
			await this.currentEditingMessage.stop();
		},
		editMessage: async (message: IMessage, { cursorAtStart = false }: { cursorAtStart?: boolean } = {}) => {
			const text = (await this.data.getDraft(message._id)) || message.attachments?.[0]?.description || message.msg;

			await this.currentEditingMessage.stop();

			if (!this.composer || !(await this.data.canUpdateMessage(message))) {
				return;
			}

			this.currentEditingMessage.setMID(message._id);
			setHighlightMessage(message._id);

			this.composer.setText(text);
			if (cursorAtStart) {
				this.composer.setCursorToStart();
			} else {
				this.composer.setCursorToEnd();
			}
			this.composer.focus();
		},
	};

	public flows: DeepWritable<ChatAPI['flows']>;

	public constructor(params: {
		rid: IRoom['_id'];
		tmid?: IMessage['_id'];
		uid: IUser['_id'] | undefined;
		actionManager: IActionManager;
		services: ChatServices;
	}) {
		const { rid, tmid } = params;
		this.rid = rid;
		this.tmid = tmid;
		this.uid = params.uid;
		this.services = params.services;
		this.quotedMessages = createQuotedMessagesAPI(() => params.services.getSetting('Message_QuoteChainLimit', 2));
		this.data = createDataAPI({ rid, tmid, uid: params.uid, services: params.services });
		this.delivery = createMessageDelivery(params.services);
		this.ActionManager = params.actionManager;
		this.currentEditingMessage = new CurrentEditingMessage(this);

		const unimplemented = () => {
			throw new Error('Flow is not implemented');
		};

		this.readStateManager = new ReadStateManager(rid);

		this.emojiPicker = {
			open: unimplemented,
			close: unimplemented,
		};

		this.action = {
			start: (action: 'typing') => {
				UserAction.start(params.rid, `user-${action}`, { tmid: params.tmid });
			},
			performContinuously: (action: 'recording' | 'uploading' | 'playing') => {
				UserAction.performContinuously(params.rid, `user-${action}`, { tmid: params.tmid });
			},
			stop: (action: 'typing' | 'recording' | 'uploading' | 'playing') => {
				UserAction.stop(params.rid, `user-${action}`, { tmid: params.tmid });
			},
		};

		this.flows = {
			uploadFiles: uploadFiles.bind(null, this),
			sendMessage: sendMessage.bind(this, this),
			processSlashCommand: processSlashCommand.bind(null, this),
			processTooLongMessage: processTooLongMessage.bind(null, this),
			processMessageEditing: processMessageEditing.bind(null, this),
			processMessageUploads: processMessageUploads.bind(null, this),
			processSetReaction: processSetReaction.bind(null, this),
			requestMessageDeletion: requestMessageDeletion.bind(this, this),
			replyBroadcast: replyBroadcast.bind(null, this),
		};
	}

	public async release() {
		if (this.currentEditingMessage.getMID()) {
			if (!this.tmid) {
				await this.currentEditingMessage.cancel();
				await this.currentEditingMessage.stop();
			}
			this.composer?.clear();
		}
	}
}
