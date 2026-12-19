import type { IMessage } from '@rocket.chat/core-typings';

export const mergeFileGroupReactions = (messages: IMessage[]): NonNullable<IMessage['reactions']> => {
	const reactions: NonNullable<IMessage['reactions']> = {};

	for (const message of messages) {
		for (const [name, { usernames }] of Object.entries(message.reactions ?? {})) {
			reactions[name] = { usernames: [...new Set([...(reactions[name]?.usernames ?? []), ...usernames])] };
		}
	}

	return reactions;
};
