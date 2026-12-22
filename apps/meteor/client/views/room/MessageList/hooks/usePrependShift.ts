import type { IMessage } from '@rocket.chat/core-typings';
import { useLayoutEffect, useRef } from 'react';

/**
 * Tells the virtualizer whether the render it is about to commit added rows above the ones already listed,
 * so it keeps the view anchored instead of letting the new rows push it.
 */
export const usePrependShift = (firstId: IMessage['_id'] | undefined, rowIndexById: ReadonlyMap<IMessage['_id'], number>): boolean => {
	const committedFirstIdRef = useRef<IMessage['_id'] | undefined>(undefined);

	useLayoutEffect(() => {
		committedFirstIdRef.current = firstId;
	}, [firstId]);

	const committedFirstId = committedFirstIdRef.current;
	return committedFirstId !== undefined && (rowIndexById.get(committedFirstId) ?? 0) > 0;
};
