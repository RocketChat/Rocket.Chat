import { getLoginUsername } from '@rocket.chat/accounts';
import type { ILoginAttempt } from '@rocket.chat/accounts';

import { settings } from '../../settings';
import { SystemLogger } from '../logger/system';

export const logFailedLoginAttempts = (login: ILoginAttempt): void => {
	if (!settings.get('Login_Logs_Enabled')) {
		return;
	}

	let user = 'unknown';
	const username = getLoginUsername(login);
	if (username && settings.get('Login_Logs_Username')) {
		user = username;
	}
	const { connection } = login;
	let { clientAddress } = connection;
	if (!settings.get('Login_Logs_ClientIp')) {
		clientAddress = '-';
	}
	let forwardedFor = connection.httpHeaders?.['x-forwarded-for'];
	let realIp = connection.httpHeaders?.['x-real-ip'];
	if (!settings.get('Login_Logs_ForwardedForIp')) {
		forwardedFor = '-';
		realIp = '-';
	}
	let userAgent = connection.httpHeaders?.['user-agent'];
	if (!settings.get('Login_Logs_UserAgent')) {
		userAgent = '-';
	}
	SystemLogger.info({
		msg: 'Failed login detected',
		user,
		clientAddress,
		forwardedFor,
		realIp,
		userAgent,
	});
};
