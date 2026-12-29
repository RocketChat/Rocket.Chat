import type { IRoom } from '@rocket.chat/core-typings';
import { usePermission, useUserSubscription } from '@rocket.chat/ui-contexts';

import { useLeaveRoomAction } from '../../../../../../hooks/menuActions/useLeaveRoom';

export const useRoomLeave = (room: IRoom) => {
	const subscription = useUserSubscription(room._id);
	const canLeave = usePermission(room.t === 'c' ? 'leave-c' : 'leave-p') && room.cl !== false && Boolean(subscription);
	const handleLeave = useLeaveRoomAction({ rid: room._id, type: room.t, name: room.fname || room.name || '', roomOpen: true });

	return canLeave ? handleLeave : null;
};
