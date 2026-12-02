import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { excludingHiddenFilter } from './statusVisibility/effectiveStatus';
import { getUsersHiddenFrom } from './statusVisibility/hiddenUsers';

export async function findOnlineUsersOfRoom(roomId: IRoom['_id'], viewerId: IUser['_id']): Promise<Pick<IUser, '_id' | 'username'>[]> {
	const hidden = await getUsersHiddenFrom(viewerId);

	return Users.findNotOfflineByRoomId<Pick<IUser, '_id' | 'username'>>(roomId, excludingHiddenFilter(hidden), {
		projection: { username: 1 },
	}).toArray();
}
