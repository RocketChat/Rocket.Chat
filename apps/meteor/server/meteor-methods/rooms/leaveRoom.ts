import { ClientSafeError, Authorization } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Subscriptions, Rooms } from '@rocket.chat/models';

import { RoomMemberActions } from '../../../definition/IRoomTypeConfig';
import { countUsersInRole } from '../../lib/authorization/countUsersInRole';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { removeUserFromRoom } from '../../lib/rooms/removeUserFromRoom';
import { roomCoordinator } from '../../lib/rooms/roomCoordinator';

export const leaveRoomMethod = async (user: IUser, rid: string): Promise<void> => {
	const room = await Rooms.findOneById(rid);
	if (!room) {
		throw new ClientSafeError('error-invalid-room', 'Invalid room', { method: 'leaveRoom' });
	}

	if (!user || !(await roomCoordinator.getRoomDirectives(room.t).allowMemberAction(room, RoomMemberActions.LEAVE, user._id))) {
		throw new ClientSafeError('error-not-allowed', 'Not allowed', { method: 'leaveRoom' });
	}

	if (
		(room.t === 'c' && !(await hasPermissionAsync(user, 'leave-c'))) ||
		(room.t === 'p' && !(await hasPermissionAsync(user, 'leave-p')))
	) {
		throw new ClientSafeError('error-not-allowed', 'Not allowed', { method: 'leaveRoom' });
	}

	const subscription = await Subscriptions.findOneByRoomIdAndUserId(rid, user._id, {
		projection: { _id: 1 },
	});
	if (!subscription) {
		throw new ClientSafeError('error-user-not-in-room', 'You are not in this room', {
			method: 'leaveRoom',
		});
	}

	// If user is room owner, check if there are other owners. If there isn't anyone else, warn user to set a new owner.
	if (await Authorization.hasAnyRole(user._id, ['owner'], room._id)) {
		const numOwners = await countUsersInRole('owner', room._id);
		if (numOwners === 1) {
			throw new ClientSafeError('error-you-are-last-owner', 'You are the last owner. Please set new owner before leaving the room.', {
				method: 'leaveRoom',
			});
		}
	}

	return removeUserFromRoom(rid, user);
};
