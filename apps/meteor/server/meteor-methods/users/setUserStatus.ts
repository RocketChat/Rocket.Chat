import { Presence, ClientSafeError } from '@rocket.chat/core-services';
import { UserStatus, type IUser } from '@rocket.chat/core-typings';
import type { Session } from '@rocket.chat/ddp-server';
import { Users } from '@rocket.chat/models';

import { limitMethodPerUser } from '../../lib/rateLimiting/ddpRateLimiter';
import { ddpServer } from '../../lib/realtime/ddpServer';
import { settings } from '../../settings';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		setUserStatus(statusType: IUser['status'], statusText: IUser['statusText']): void;
	}
}

export const setUserStatusMethod = async (
	user: Pick<IUser, '_id' | 'username' | 'name' | 'status' | 'statusDefault' | 'roles' | 'statusText'>,
	statusType: IUser['status'],
	statusText: IUser['statusText'],
): Promise<void> => {
	if (statusText != null && !settings.get('Accounts_AllowUserStatusMessageChange')) {
		throw new ClientSafeError('error-not-allowed', 'Not allowed', {
			method: 'setUserStatus',
		});
	}

	const effectiveStatus = statusType || user.statusDefault || UserStatus.ONLINE;

	if (effectiveStatus === UserStatus.OFFLINE && !settings.get('Accounts_AllowInvisibleStatusOption')) {
		throw new ClientSafeError('error-status-not-allowed', 'Invisible status is disabled', {
			method: 'setUserStatus',
		});
	}

	await Presence.setStatus(user._id, effectiveStatus, statusText);
};

// TODO: deprecate in favor of the users.setStatus endpoint
ddpServer.methods({
	async setUserStatus(this: Session, statusType: IUser['status'], statusText: IUser['statusText']) {
		const user =
			this.userId &&
			(await Users.findOneById<Pick<IUser, '_id' | 'username' | 'name' | 'status' | 'statusDefault' | 'roles' | 'statusText'>>(
				this.userId,
				{
					projection: { username: 1, name: 1, status: 1, statusDefault: 1, roles: 1, statusText: 1 },
				},
			));
		if (!user) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', { method: 'setUserStatus' });
		}

		await setUserStatusMethod(user, statusType, statusText);
	},
});

if (process.env.TEST_MODE !== 'true' && process.env.TEST_MODE !== 'api') {
	limitMethodPerUser('setUserStatus', 1, 1000);
}
