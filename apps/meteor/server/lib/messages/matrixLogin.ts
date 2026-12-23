import type { IMeteorLoginToken } from '@rocket.chat/core-typings';
import { Settings, Users } from '@rocket.chat/models';
import { getLoginExpirationInMs } from '@rocket.chat/tools';

import { matrixDeviceId } from './matrixDeviceId';

export async function matrixLoginCutoff() {
	const days = await Settings.getValueById<number>('Accounts_LoginExpiration');
	return Date.now() - getLoginExpirationInMs(days);
}

export const matrixLoginFields = {
	projection: {
		'username': 1,
		'active': 1,
		'services.resume.loginTokens.hashedToken': 1,
		'services.resume.loginTokens.type': 1,
		'services.resume.loginTokens.when': 1,
		'services.resume.loginTokens.matrixDevice': 1,
	},
	readPreference: 'primary',
} as const;

/** A suspended device can receive encrypted events but cannot authorize a request. */
export async function currentMatrixLogin(uid: string, token: string, includeSuspended = false) {
	const [cutoff, user] = await Promise.all([
		matrixLoginCutoff(),
		Users.findOneById(uid, {
			...matrixLoginFields,
			projection: { ...matrixLoginFields.projection, ...(includeSuspended && { 'services.resume.matrixSuspended': 1 }) },
		}),
	]);
	if (!user?.active || !user.username) return;
	const { loginTokens = [], matrixSuspended = [] } = user.services?.resume ?? {};
	const login = loginTokens.find(
		(item): item is IMeteorLoginToken =>
			'when' in item && !('type' in item && item.type === 'personalAccessToken') && item.hashedToken === token && +item.when >= cutoff,
	);
	if (!login) return;
	return {
		username: user.username,
		cutoff,
		login,
		loginTokens,
		matrixSuspended,
		deviceId: login.matrixDevice?.deviceId ?? matrixDeviceId(token),
	};
}
