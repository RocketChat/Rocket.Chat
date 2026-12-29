import type { IMessage } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';

import { withDebouncing } from '../../lib/utils/highOrderFunctions';
import type { ComposerAPI } from './chats/ChatAPI';
import { createUploadsAPI } from './chats/uploads';

export type SetText = (
	text: string,
	options?: {
		selection?:
			| { readonly start?: number; readonly end?: number }
			| ((previous: { readonly start: number; readonly end: number }) => { readonly start?: number; readonly end?: number });
		skipFocus?: boolean;
	},
) => void;

export const triggerEvent = (input: HTMLElement, evt: string): void => {
	const event = new Event(evt, { bubbles: true });
	// TODO: Remove this hack for react to trigger onChange
	const tracker = (input as HTMLElement & { _valueTracker?: { setValue(value: string): void } })._valueTracker;
	if (tracker) {
		tracker.setValue(new Date().toString());
	}
	input.dispatchEvent(event);
};

type ComposerAPICoreParams = {
	input: HTMLElement;
	room: { rid: string; tmid?: string };
	initialValue: string;
	save: () => void;
	discardDraft: () => void;
	isEditing: () => boolean;
	setText: SetText;
	focus: ComposerAPI['focus'];
	prepareQuotedMessage?: (message: IMessage) => IMessage;
};

type ComposerAPICore = Pick<
	ComposerAPI,
	| 'release'
	| 'insertText'
	| 'insertNewLine'
	| 'clear'
	| 'focus'
	| 'quoteMessage'
	| 'dismissQuotedMessage'
	| 'dismissAllQuotedMessages'
	| 'quotedMessages'
	| 'uploads'
>;

export const createComposerAPICore = ({
	input,
	room: { rid, tmid },
	initialValue,
	save,
	discardDraft,
	isEditing,
	setText,
	focus,
	prepareQuotedMessage = (message) => message,
}: ComposerAPICoreParams): ComposerAPICore => {
	const emitter = new Emitter<{
		quotedMessagesUpdate: void;
	}>();

	let _quotedMessages: IMessage[] = [];

	const notifyQuotedMessagesUpdate = (): void => {
		emitter.emit('quotedMessagesUpdate');
	};

	const insertText = (text: string): void => {
		setText(text, {
			selection: ({ start }) => ({
				start: start + text.length,
				end: start + text.length,
			}),
		});
	};

	const clear = (): void => {
		setText('');
		discardDraft();
	};

	const insertNewLine = (): void => insertText('\n');

	const quoteMessage = async (message: IMessage): Promise<void> => {
		_quotedMessages = [..._quotedMessages.filter((_message) => _message._id !== message._id), prepareQuotedMessage(message)];
		notifyQuotedMessagesUpdate();
		input.focus();
	};

	const dismissQuotedMessage = async (mid: IMessage['_id']): Promise<void> => {
		_quotedMessages = _quotedMessages.filter((message) => message._id !== mid);
		notifyQuotedMessagesUpdate();
	};

	const dismissAllQuotedMessages = async (): Promise<void> => {
		_quotedMessages = [];
		notifyQuotedMessagesUpdate();
	};

	const quotedMessages = {
		get: () => _quotedMessages,
		subscribe: (callback: () => void) => emitter.on('quotedMessagesUpdate', callback),
	};

	let leftWhileEditing = false;

	const persist = withDebouncing({ wait: 300 })(() => {
		if (leftWhileEditing || isEditing()) {
			return;
		}

		save();
	});

	// The edit ends right after the composer is left, before the pending save runs.
	const release = (): void => {
		leftWhileEditing = isEditing();
		input.removeEventListener('input', persist);
	};

	setText(initialValue, {
		skipFocus: true,
	});

	input.addEventListener('input', persist);

	return {
		release,
		insertText,
		insertNewLine,
		clear,
		focus,
		quoteMessage,
		dismissQuotedMessage,
		dismissAllQuotedMessages,
		quotedMessages,
		uploads: createUploadsAPI({ rid, tmid }),
	};
};
