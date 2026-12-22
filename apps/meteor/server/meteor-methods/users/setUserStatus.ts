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

Meteor.methods<ServerMethods>({
	async setUserStatus(statusType, statusText) {
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', { method: 'setUserStatus' });
		}

		await Presence.setOwnStatus(this.userId, statusType, statusText);
	},
});

if (process.env.TEST_MODE !== 'true' && process.env.TEST_MODE !== 'api') {
	limitMethodPerUser('setUserStatus', 1, 1000);
}
