import type { IRoom } from '@rocket.chat/core-typings';

import { LegacyRoomManager } from '../../../lib/LegacyRoomManager';

// A thread URL can use the room ID, but channels and groups share a stream under their stored name, not a route alias or display name.
export const openRoomStream = (room: IRoom) => {
	const identifier = room.t === 'd' || room.t === 'l' ? room._id : room.name;
	if (identifier) {
		LegacyRoomManager.open({ typeName: room.t + identifier, rid: room._id });
	}
};
