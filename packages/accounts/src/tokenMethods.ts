import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMeteorLoginToken } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import type { LoginContext, LoginInvocation } from './attemptLogin.js';
import { loginUser } from './attemptLogin.js';
import { runOnLogout } from './loginHooks.js';
import { generateStampedLoginToken, hashStampedToken } from './loginTokens.js';

const notLoggedInError = () => new ClientSafeError('You are not logged in.');

/**
 * The `getNewToken` method: gives the connection a new login token that expires with its current one, so a stolen token can't be renewed.
 */
export const getNewTokenMethod = async (
	invocation: LoginInvocation,
	context: LoginContext,
): Promise<{ id: string; token: string; tokenExpires: Date }> => {
	const { connection, userId } = invocation;
	const user = userId && (await Users.findOneById(userId, { projection: { 'services.resume.loginTokens': 1 } }));
	if (!userId || !user) {
		throw notLoggedInError();
	}

	const currentHashedToken = context.connectionTokens.get(connection.id);
	const current = user.services?.resume?.loginTokens?.find(({ hashedToken }) => hashedToken === currentHashedToken);
	if (!current) {
		throw new ClientSafeError('Invalid login token');
	}

	const stamped = { token: generateStampedLoginToken().token, when: (current as IMeteorLoginToken).when };
	await Users.addLoginToken(userId, hashStampedToken(stamped));
	return loginUser(invocation, userId, context, stamped);
};

/**
 * The `removeOtherTokens` method: removes every login token of the user but the connection's.
 */
export const removeOtherTokensMethod = async (
	{ connection, userId }: LoginInvocation,
	{ connectionTokens }: Pick<LoginContext, 'connectionTokens'>,
): Promise<void> => {
	if (!userId) {
		throw notLoggedInError();
	}
	await Users.removeNonLoginTokensExcept(userId, connectionTokens.get(connection.id));
};

/**
 * The `logoutAllClients` method: removes every login token of the user and logs the connection out, even when the tokens can't be removed.
 */
export const logoutAllClientsMethod = async (
	invocation: LoginInvocation,
	{ onError, connectionTokens }: Pick<LoginContext, 'onError' | 'connectionTokens'>,
): Promise<void> => {
	const { connection, userId } = invocation;
	connectionTokens.set(userId, connection, null, onError);
	try {
		try {
			await Users.unsetLoginTokens(userId);
		} finally {
			await runOnLogout({ connection, userId }, onError);
		}
	} catch (error) {
		onError('Exception while logging out all clients', error);
		throw new ClientSafeError('logout-all-clients-failed', 'Failed to log out all clients');
	} finally {
		await invocation.setUserId?.(null);
	}
};
