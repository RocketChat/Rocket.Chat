import type { IMessage } from '@rocket.chat/core-typings';
import { useCallback, useMemo, useState } from 'react';

import { useRoomSubscription } from '../../../contexts/RoomContext';

export type ThreadUnreadSince = {
	since: Date | undefined;
	dismiss: () => void;
};

export const useThreadUnreadSince = (tmid: IMessage['_id']): ThreadUnreadSince => {
	const unreadSince = useRoomSubscription()?.tunreadSince?.[tmid];

	const [onOpen, setOnOpen] = useState({ tmid, since: unreadSince });
	if (onOpen.tmid !== tmid) {
		setOnOpen({ tmid, since: unreadSince });
	}

	const dismiss = useCallback(() => setOnOpen((current) => ({ ...current, since: undefined })), []);

	return useMemo(() => ({ since: onOpen.since, dismiss }), [onOpen.since, dismiss]);
};
