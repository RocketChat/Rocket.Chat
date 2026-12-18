import { Presence, ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Meteor } from 'meteor/meteor';

import { limitMethodPerUser } from '../../lib/rateLimiting/ddpRateLimiter';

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
	await Presence.setOwnStatus(user._id, statusType, statusText);
};

Meteor.methods<ServerMethods>({
	setUserStatus: async (statusType, statusText) => {
		const user = (await Meteor.userAsync()) as IUser;
		if (!user) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', { method: 'setUserStatus' });
		}

		await setUserStatusMethod(user, statusType, statusText);
	},
});

if (process.env.TEST_MODE !== 'true' && process.env.TEST_MODE !== 'api') {
	limitMethodPerUser('setUserStatus', 1, 1000);
}
