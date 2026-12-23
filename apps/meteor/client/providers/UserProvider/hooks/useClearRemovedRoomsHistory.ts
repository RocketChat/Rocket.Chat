import type { IUser } from '@rocket.chat/core-typings';
import { useStream } from '@rocket.chat/ui-contexts';
import { useEffect } from 'react';

import { e2eSearchIndexRuntime } from '../../../lib/e2eeSearch/e2eSearchIndex';
import { LegacyRoomManager } from '../../../lib/LegacyRoomManager';
import { RoomHistoryManager } from '../../../lib/RoomHistoryManager';
import { sdk } from '../../../lib/SDKClient';

export const useClearRemovedRoomsHistory = (userId: IUser['_id'] | undefined) => {
	const subscribeToNotifyUser = useStream('notify-user');
	useEffect(() => {
		if (!userId) {
			return;
		}

		return subscribeToNotifyUser(`${userId}/subscriptions-changed`, (event, data) => {
			if (data.t !== 'l' && event === 'removed' && data.rid) {
				if (!LegacyRoomManager.closeByRid(data.rid)) {
					RoomHistoryManager.clear(data.rid);
				}
				// Background listeners must not keep the previous membership's shared stream alive.
				sdk.stop('room-messages', data.rid);
				void e2eSearchIndexRuntime.onRoomRemoved(data.rid);
			}
		});
	}, [userId, subscribeToNotifyUser]);
};
