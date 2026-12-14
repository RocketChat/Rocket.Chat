import type { IRoom, IUser } from '@rocket.chat/core-typings';

import { canSendMessageAsync } from '../authorization/canSendMessage';
import { hasPermissionAsync } from '../authorization/hasPermission';

export type CanStartConferenceResult = { canStart: true } | { canStart: false; reason: string };

/** Whether the user may start a conference in the room: they manage its calls and may post the call message there. */
export const canStartConference = async (
	user: Pick<IUser, '_id' | 'username' | 'type' | 'roles'>,
	rid: IRoom['_id'],
): Promise<CanStartConferenceResult> => {
	if (!(await hasPermissionAsync(user, 'call-management', rid))) {
		return { canStart: false, reason: 'User does not have the permissions required for this action' };
	}

	try {
		await canSendMessageAsync(rid, { uid: user._id, username: user.username, type: user.type ?? 'user' });
	} catch {
		return { canStart: false, reason: 'User cannot send messages in this room' };
	}

	return { canStart: true };
};
