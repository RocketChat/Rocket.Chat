import { Accounts } from 'meteor/accounts-base';

import { getLoginOptions } from '../auth/ILoginAttempt';
import { callbacks } from '../callbacks';
import { checkCodeForUser } from './code';

Accounts.registerLoginHandler('totp', function (options) {
	if (!options.totp?.code) {
		return;
	}

	// @ts-expect-error - not sure how to type this yet
	return Accounts._runLoginHandlers(this, options.totp.login);
});

callbacks.add(
	'onValidateLogin',
	async (login) => {
		if (
			!login.user ||
			login.type === 'resume' ||
			login.type === 'proxy' ||
			login.type === 'cas' ||
			(login.type === 'password' && login.methodName === 'resetPassword') ||
			login.methodName === 'verifyEmail'
		) {
			return login;
		}

		const options = getLoginOptions(login);
		const totp = options && 'totp' in options ? options.totp : undefined;

		await checkCodeForUser({
			user: login.user,
			code: totp?.code,
			options: { disablePasswordFallback: true, issueResendChallenge: true },
		});

		return login;
	},
	callbacks.priority.MEDIUM,
	'2fa',
);
