import { Logger } from '@rocket.chat/logger';
import { Accounts } from 'meteor/accounts-base';

import { isLoginAttempt } from '../../lib/auth/ILoginAttempt';
import type { ILoginAttempt } from '../../lib/auth/ILoginAttempt';
import { recordFailedLoginAttempt } from '../../lib/auth/recordFailedLoginAttempt';
import { saveSuccessfulLogin } from '../../lib/auth/restrictLoginAttempts';
import { callbacks } from '../../lib/callbacks';
import { settings } from '../../settings';

const logger = new Logger('LoginProtection');

Accounts.onLoginFailure(async (login: unknown) => {
	if (!isLoginAttempt(login)) {
		logger.warn(`Rejected malformed login failure payload: ${JSON.stringify(isLoginAttempt.errors)}`);
		return;
	}

	await recordFailedLoginAttempt(login);
});

callbacks.add('afterValidateLogin', (login: ILoginAttempt) => {
	if (!settings.get('Block_Multiple_Failed_Logins_Enabled')) {
		return;
	}

	return saveSuccessfulLogin(login);
});
