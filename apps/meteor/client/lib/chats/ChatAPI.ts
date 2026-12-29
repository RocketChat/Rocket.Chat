import type { IMessage, IRoom, ISubscription, IE2EEMessage, IUpload, Serialized } from '@rocket.chat/core-typings';
import type { FileEncryption } from '@rocket.chat/ddp-client/e2ee';
import type { RoomsMediaConfirmProps } from '@rocket.chat/rest-typings';
import type { IActionManager } from '@rocket.chat/ui-contexts';
import type { RefObject } from 'react';

import type { FormattingButton } from '../messageBoxFormatting';
import type { ReadStateManager } from './readStateManager';
import type { Upload, EncryptedFile } from './Upload';

type Subscribable<T> = {
	get(): T;
	subscribe(callback: () => void): () => void;
};

export type ComposerAPI = {
	release(): void;
	readonly text: string;
	readonly selection: { readonly start: number; readonly end: number };
	setText(
		text: string,
		options?: {
			selection?:
				| { readonly start?: number; readonly end?: number }
				| ((previous: { readonly start: number; readonly end: number }) => { readonly start?: number; readonly end?: number });
			skipFocus?: boolean;
		},
	): void;
	wrapSelection(pattern: string): {
		selectionStart: number;
		selectionEnd: number;
		value: string;
	};
	insertText(text: string): void;
	insertNewLine(): void;
	clear(): void;
	focus(): void;
	blur(): void;

	getCursorPosition(): number | undefined;

	substring(start: number, end?: number): string;

	replaceText(
		text: string,
		selection: {
			start: number;
			end: number;
		},
	): void;

	setCursorToEnd(): void;
	setCursorToStart(): void;
	replyWith(text: string): Promise<void>;
	quoteMessage(message: IMessage): Promise<void>;
	dismissQuotedMessage(mid: IMessage['_id']): Promise<void>;
	dismissAllQuotedMessages(): Promise<void>;
	readonly quotedMessages: Subscribable<IMessage[]>;

	setEditingMode(editing: boolean): void;
	readonly editing: Subscribable<boolean>;

	setRecordingMode(recording: boolean): void;
	readonly recording: Subscribable<boolean>;

	setRecordingVideo(recording: boolean): void;
	readonly recordingVideo: Subscribable<boolean>;

	setIsMicrophoneDenied(isMicrophoneDenied: boolean): void;
	readonly isMicrophoneDenied: Subscribable<boolean>;

	readonly formatters: Subscribable<FormattingButton[]>;

	readonly composerRef: RefObject<HTMLElement | null>;

	readonly uploads: UploadsAPI;
};

export type DataAPI = {
	composeMessage(
		text: string,
		options: { sendToChannel?: boolean; quotedMessages: IMessage[]; originalMessage?: IMessage | null },
	): Promise<IMessage>;
	findMessageByID(mid: IMessage['_id']): Promise<IMessage | null>;
	getMessageByID(mid: IMessage['_id']): Promise<IMessage>;
	findLastMessage(): Promise<IMessage | undefined>;
	getLastMessage(): Promise<IMessage>;
	findPreviousOwnMessage(message?: IMessage): Promise<IMessage | undefined>;
	getPreviousOwnMessage(message: IMessage): Promise<IMessage>;
	findNextOwnMessage(message: IMessage): Promise<IMessage | undefined>;
	getNextOwnMessage(message: IMessage): Promise<IMessage>;
	pushEphemeralMessage(message: Omit<IMessage, 'rid' | 'tmid'>): Promise<void>;
	canUpdateMessage(message: IMessage): Promise<boolean>;
	updateMessage(message: Pick<IMessage, '_id' | 't'> & Partial<Omit<IMessage, '_id' | 't'>>, previewUrls?: string[]): Promise<void>;
	canDeleteMessage(message: IMessage): Promise<boolean>;
	deleteMessage(msgIdOrMsg: IMessage | IMessage['_id']): Promise<void>;
	getDraft(mid: IMessage['_id'] | undefined): Promise<string | undefined>;
	discardDraft(mid: IMessage['_id'] | undefined): Promise<void>;
	saveDraft(mid: IMessage['_id'] | undefined, text: string): Promise<void>;
	findRoom(): Promise<IRoom | undefined>;
	getRoom(): Promise<IRoom>;
	isSubscribedToRoom(): Promise<boolean>;
	joinRoom(): Promise<void>;
	findDiscussionByID(drid: IRoom['_id']): Promise<IRoom | undefined>;
	getDiscussionByID(drid: IRoom['_id']): Promise<IRoom>;
	findSubscription(): Promise<ISubscription | undefined>;
	getSubscription(): Promise<ISubscription>;
};

export type EncryptedFileUploadContent = {
	rawFile: File;
	fileContent: { raw: Partial<IUpload>; encrypted?: IE2EEMessage['content'] };
	encryptedFile: EncryptedFile;
	imageDimensions?: { height: number; width: number };
};

export type UploadsAPI = {
	get(): readonly Upload[];
	subscribe(callback: () => void): () => void;
	wipeFailedOnes(): void;
	attach(): void;
	detach(): void;
	getProcessingUploads(): boolean;
	setProcessingUploads(processing: boolean): void;
	cancel(id: Upload['id']): void;
	removeUpload(id: Upload['id']): void;
	editUploadFileName: (id: Upload['id'], fileName: string) => void;
	editUploadAltText: (id: Upload['id'], altText: string) => void;
	stageMatrix(file: File, voice: boolean): void;
	send(file: File, encrypted?: never): Promise<void>;
	send(file: File, encrypted: EncryptedFileUploadContent): Promise<void>;
};

export type SubmittedEdit = { mid: string; composer: ComposerAPI; text: string };

/** What the user submitted, taken before the composer can change. */
export type SubmittedDraft = {
	text: string;
	submittedText: string;
	composer?: ComposerAPI;
	quotes: IMessage[];
	edit?: SubmittedEdit;
	hasFiles: boolean;
	tmid?: IMessage['_id'];
	tshow?: boolean;
	fromComposer: boolean;
};

export type MessageDelivery = {
	/**
	 * Sends the draft when its room does not take messages through the ordinary flow, and tells whether it went. Otherwise
	 * resolves to the message being edited, or `null` for a new one, for the ordinary flow to go on.
	 */
	submitDraft(chat: ChatAPI, draft: SubmittedDraft): Promise<boolean | IMessage | null>;
	/**
	 * Resolves to `true` when nothing is left for the ordinary upload to do, also after a refusal. `uploads` is where the user
	 * added the files, as the composer can change meanwhile.
	 */
	stageFiles(chat: ChatAPI, room: IRoom, uploads: UploadsAPI, options: { files: readonly File[]; voice: boolean }): Promise<boolean>;
	assertCanSend(rid: IRoom['_id']): void;
	/** Encrypts the message when the room asks for it, and rejects when it must not be sent. */
	prepare(message: IMessage): Promise<IMessage>;
	send(message: IMessage, previewUrls?: string[]): Promise<Serialized<IMessage>>;
	/** Resolves to `null` when the files of the room go unencrypted, and rejects when that cannot be told. */
	getFileEncryption(rid: IRoom['_id']): Promise<FileEncryption | null>;
	confirmFile(rid: IRoom['_id'], fileId: string, message: RoomsMediaConfirmProps): Promise<void>;
};

export type ChatAPI = {
	readonly uid: string | undefined;
	readonly tmid?: IMessage['_id'];
	readonly composer?: ComposerAPI;
	readonly setComposerAPI: (composer?: ComposerAPI) => void;
	readonly subscribeToComposer: (callback: () => void) => () => void;
	readonly data: DataAPI;
	readonly delivery: MessageDelivery;
	readonly readStateManager: ReadStateManager;
	readonly messageEditing: {
		toPreviousMessage(): Promise<void>;
		toNextMessage(): Promise<void>;
		editMessage(message: IMessage, options?: { cursorAtStart?: boolean }): Promise<void>;
	};

	readonly currentEditingMessage: {
		setMID(mid: IMessage['_id']): void;
		getMID(): string | undefined;
		reset(): Promise<boolean>;
		stop(submitted?: SubmittedEdit): Promise<void>;
		cancel(): Promise<void>;
	};

	readonly emojiPicker: {
		open(el: Element, cb: (emoji: string) => void, onClose?: () => void): void;
		close(): void;
	};

	readonly action: {
		start(action: 'typing'): void;
		stop(action: 'typing' | 'recording' | 'uploading' | 'playing'): void;
		performContinuously(action: 'recording' | 'uploading' | 'playing'): void;
	};

	ActionManager: IActionManager;

	readonly flows: {
		readonly uploadFiles: (options: { files: readonly File[]; resetFileInput?: () => void; voice?: boolean }) => Promise<void>;
		readonly sendMessage: ({
			text,
			tshow,
		}: {
			text: string;
			fromComposer?: boolean;
			tshow?: boolean;
			previewUrls?: string[];
			isSlashCommandAllowed?: boolean;
			tmid?: IMessage['tmid'];
		}) => Promise<boolean>;
		readonly processSlashCommand: (message: IMessage, userId: string | null) => Promise<boolean>;
		readonly processTooLongMessage: (message: IMessage) => Promise<boolean>;
		readonly processMessageEditing: (
			message: Pick<IMessage, '_id' | 'rid' | 't'> & Partial<Omit<IMessage, '_id' | 'rid' | 't'>>,
			previewUrls?: string[],
		) => Promise<boolean>;
		readonly processMessageUploads: (message: IMessage) => Promise<boolean>;
		readonly processSetReaction: (message: Pick<IMessage, 'msg'>) => Promise<boolean>;
		readonly requestMessageDeletion: (message: IMessage) => Promise<void>;
		readonly replyBroadcast: (message: IMessage) => Promise<void>;
	};
};
