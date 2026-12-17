import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { Rooms, Subscriptions } from '@rocket.chat/models';

import { canAccessRoomIdAsync } from '../authorization/canAccessRoom';
import { hasPermissionAsync } from '../authorization/hasPermission';

/**
 * Whether the user may create, rename or delete the links of a room: they are in it when it is a DM, or else hold
 * `manage-conference-links` for it, which in a room other than a DM also takes being able to see it.
 */
export const canManageConferenceRoom = async (user: Pick<IUser, '_id' | 'roles'>, rid: IRoom['_id']): Promise<boolean> => {
	const room = await Rooms.findOneById<Pick<IRoom, 't'>>(rid, { projection: { t: 1 } });
	if (!room) {
		return false;
	}

	if (room.t === 'd') {
		if (await Subscriptions.findOneByRoomIdAndUserId(rid, user._id, { projection: { _id: 1 } })) {
			return true;
		}
	} else if (!(await canAccessRoomIdAsync(rid, user._id))) {
		return false;
	}

	return hasPermissionAsync(user, 'manage-conference-links', rid);
};
