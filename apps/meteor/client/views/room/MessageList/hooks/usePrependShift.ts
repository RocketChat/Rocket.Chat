import type { IMessage } from '@rocket.chat/core-typings';
import { useLayoutEffect, useRef } from 'react';

// Tells the virtualizer whether the render it is about to commit added older messages above the ones already listed,
// so it keeps the view anchored instead of letting the new rows push it.
export const usePrependShift = (messages: IMessage[]): boolean => {
	const committedFirstIdRef = useRef<IMessage['_id'] | undefined>(undefined);
	const firstId = messages[0]?._id;

	useLayoutEffect(() => {
		committedFirstIdRef.current = firstId;
	}, [firstId]);

	const committedFirstId = committedFirstIdRef.current;
	return committedFirstId !== undefined && committedFirstId !== firstId && messages.some((message) => message._id === committedFirstId);
};
