import type { LoginHandler } from '@rocket.chat/accounts';
import { getLoginOptions, registerLoginHandler, runLoginHandlers } from '@rocket.chat/accounts';

import { callbacks } from '../callbacks';
import { checkCodeForUser } from './code';

export const totpLoginHandler: LoginHandler = function (options, context) {
	if (!options.totp?.code) {
		return;
	}

	return runLoginHandlers(this, options.totp.login, context);
};

registerLoginHandler('totp', totpLoginHandler);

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
