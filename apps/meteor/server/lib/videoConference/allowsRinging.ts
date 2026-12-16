import type { IUser } from '@rocket.chat/core-typings';

import { hasPermissionAsync } from '../authorization/hasPermission';

/** Whether a start rings the people it calls: only when the caller asked for it and may ring people. */
export const allowsRinging = async (user: Pick<IUser, '_id' | 'roles'>, requested: boolean | undefined): Promise<boolean> =>
	Boolean(requested) && hasPermissionAsync(user, 'videoconf-ring-users');
