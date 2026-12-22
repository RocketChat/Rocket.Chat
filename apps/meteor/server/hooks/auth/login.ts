import { Logger } from '@rocket.chat/logger';

import { isLoginAttempt } from '../../lib/auth/ILoginAttempt';
import type { ILoginAttempt } from '../../lib/auth/ILoginAttempt';
import { loginHooks } from '../../lib/auth/login/hooks';
import { logFailedLoginAttempts } from '../../lib/auth/logLoginAttempts';
import { saveFailedLoginAttempts, saveSuccessfulLogin } from '../../lib/auth/restrictLoginAttempts';
import { callbacks } from '../../lib/callbacks';
import { settings } from '../../settings';

const logger = new Logger('LoginProtection');

const ignoredErrorTypes = ['totp-required', 'error-login-blocked-for-user'];

loginHooks.onLoginFailure(async (login: unknown) => {
	if (!isLoginAttempt(login)) {
		logger.warn(`Rejected malformed login failure payload: ${JSON.stringify(isLoginAttempt.errors)}`);
		return;
	}

	if (
		settings.get('Block_Multiple_Failed_Logins_Enabled') &&
		login.error?.error &&
		!ignoredErrorTypes.includes(String(login.error.error))
	) {
		await saveFailedLoginAttempts(login);
	}

	logFailedLoginAttempts(login);
});

callbacks.add('afterValidateLogin', (login: ILoginAttempt) => {
	if (!settings.get('Block_Multiple_Failed_Logins_Enabled')) {
		return;
	}

	return saveSuccessfulLogin(login);
});
