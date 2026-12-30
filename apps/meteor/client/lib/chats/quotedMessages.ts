import type { IMessage } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';

import { limitQuoteChain } from '../limitQuoteChain';
import type { QuotedMessagesAPI } from './ChatAPI';

/** The messages the next message of a chat will quote. */
export const createQuotedMessagesAPI = (getQuoteChainLimit: () => number): QuotedMessagesAPI => {
	const events = new Emitter<{ change: void }>();
	let messages: IMessage[] = [];

	const set = (newMessages: IMessage[]): void => {
		messages = newMessages;
		events.emit('change');
	};

	return {
		get: () => messages,
		subscribe: (callback) => events.on('change', callback),
		add: (message) => set([...messages.filter(({ _id }) => _id !== message._id), limitQuoteChain(message, getQuoteChainLimit())]),
		dismiss: (mid) => set(messages.filter(({ _id }) => _id !== mid)),
		dismissAll: () => set([]),
	};
};
