import { AppEvents, Apps } from '@rocket.chat/apps';
import type { IUser } from '@rocket.chat/core-typings';

import { loginHooks } from '../lib/auth/login/hooks';
import { afterLogoutCleanUpCallback } from '../lib/callbacks/afterLogoutCleanUpCallback';

export const runUserLogoutCleanUp = async (user: IUser): Promise<void> => {
	setImmediate(() => {
		void afterLogoutCleanUpCallback.run(user);
	});

	await Apps.self?.triggerEvent(AppEvents.IPostUserLoggedOut, user);
};

loginHooks.onLogout(async ({ user }) => {
	if (!user) {
		return;
	}

	await runUserLogoutCleanUp(user);
});
