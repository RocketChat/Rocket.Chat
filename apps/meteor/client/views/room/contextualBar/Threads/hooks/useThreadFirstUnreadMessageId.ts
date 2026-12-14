import type { IMessage } from '@rocket.chat/core-typings';
import { useUserId } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo } from 'react';

import type { ThreadUnreadSince } from './useThreadUnreadSince';

export const useThreadFirstUnreadMessageId = (
	{ since, dismiss }: ThreadUnreadSince,
	messages: IMessage[],
	hasPreviousPage: boolean,
): IMessage['_id'] | undefined => {
	const uid = useUserId();

	const sinceTime = since ? new Date(since).getTime() : undefined;

	const firstUnread = useMemo(() => {
		if (sinceTime === undefined) {
			return undefined;
		}

		if (hasPreviousPage && !messages.some((message) => message.ts.getTime() <= sinceTime)) {
			return undefined;
		}

		return messages.find((message) => message.ts.getTime() >= sinceTime && message.u._id !== uid);
	}, [sinceTime, messages, hasPreviousPage, uid]);

	const answered =
		sinceTime !== undefined && messages.some((message) => !message.temp && message.u._id === uid && message.ts.getTime() > sinceTime);

	useEffect(() => {
		if (answered) {
			dismiss();
		}
	}, [answered, dismiss]);

	return answered ? undefined : firstUnread?._id;
};
