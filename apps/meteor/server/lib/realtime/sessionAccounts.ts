import { hashLoginToken, loginMethod, logoutMethod, seedConnectionLoginToken } from '@rocket.chat/accounts';
import type { SessionAccounts, Session } from '@rocket.chat/ddp-server';

import { getLoginContext, onError } from '../auth/login/loginContext';
import { getMeteorConnection } from './meteorConnection';
import { toClientSafeError } from './meteorMethods';

const sessionInvocation = (session: Session) => {
	const connection = getMeteorConnection(session);
	seedConnectionLoginToken(connection, session.userToken);
	return { connection, userId: session.userId ?? null, setUserId: () => undefined };
};

const rethrowClientSafe = (error: unknown): never => {
	throw toClientSafeError(error);
};

/**
 * Logs sessions in and out with the `login` and `logout` methods, so every login hook still runs.
 */
export const sessionAccounts: SessionAccounts = {
	async login(session, [options]) {
		const result = await loginMethod(sessionInvocation(session), options, getLoginContext()).catch(rethrowClientSafe);
		return { result, hashedToken: hashLoginToken(result.token) };
	},
	async logout(session) {
		await logoutMethod(sessionInvocation(session), onError).catch(rethrowClientSafe);
	},
};
