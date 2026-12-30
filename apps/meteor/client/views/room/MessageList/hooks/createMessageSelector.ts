import type { IMessage } from '@rocket.chat/core-typings';

import type { Messages } from '../../../../stores';

type MessageState = typeof Messages.state;

export const createMessageSelector = (predicate: (message: IMessage) => boolean) => {
	let previous: MessageState['records'] | undefined;
	let messages: IMessage[];

	return (state: MessageState): IMessage[] => {
		// React can read the same snapshot several times before committing a render.
		if (state.records !== previous) {
			const selected: IMessage[] = [];
			for (const message of state.records.values()) {
				if (predicate(message)) {
					selected.push(message);
				}
			}
			messages = selected.sort((a, b) => a.ts.getTime() - b.ts.getTime());
			previous = state.records;
		}

		return messages;
	};
};
