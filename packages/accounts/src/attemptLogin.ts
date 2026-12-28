import type { IMethodConnection } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import { getLoginExpirationInMs } from '@rocket.chat/tools';

import type { LoginHandlerContext, LoginHandlerResult } from './handlers.js';
import { runLoginHandlers } from './handlers.js';
import type { ILoginAttempt } from './ILoginAttempt.js';
import type { Attempt, ErrorHandler } from './loginHooks.js';
import { runOnLogin, runOnLoginFailure, runOnLogout, validateLogin } from './loginHooks.js';
import { generateStampedLoginToken, hashLoginToken, hashStampedToken } from './loginTokens.js';
import { isLoginMethodOptions } from './schemas.js';

export type LoginInvocation = {
	connection: IMethodConnection;
	userId?: string | null;
	setUserId?(userId: string | null): Promise<void> | void;
};

/**
 * Where the login token of each connection is kept.
 */
export type ConnectionTokens = {
	get(connectionId: string): string | undefined;
	set(userId: string | null | undefined, connection: IMethodConnection, hashedToken: string | null, onError: ErrorHandler): void;
};

export type LoginContext = LoginHandlerContext & { connectionTokens: ConnectionTokens };

export type LoginResult = { id: string; token: string; tokenExpires: Date; type: string; [k: string]: unknown };

/**
 * Logs the connection in as the user with the given token, or a new one, and answers with the token and its expiry.
 */
export const loginUser = async (
	invocation: LoginInvocation,
	userId: string,
	{ onError, loginExpirationInDays, connectionTokens }: LoginContext,
	stamped?: { token: string; when: Date | number },
): Promise<{ id: string; token: string; tokenExpires: Date }> => {
	if (!stamped) {
		const generated = generateStampedLoginToken();
		await Users.addLoginToken(userId, hashStampedToken(generated));
		stamped = generated;
	}

	connectionTokens.set(userId, invocation.connection, hashLoginToken(stamped.token), onError);
	await invocation.setUserId?.(userId);

	return {
		id: userId,
		token: stamped.token,
		tokenExpires: new Date(+new Date(stamped.when) + getLoginExpirationInMs(loginExpirationInDays)),
	};
};

/**
 * Turns a login handler's result into an attempt the validators judge, logging in when they allow it and throwing the attempt's error when not.
 */
export const attemptLogin = async (
	invocation: LoginInvocation,
	methodName: ILoginAttempt['methodName'],
	methodArgs: unknown[],
	result: LoginHandlerResult,
	context: LoginContext,
): Promise<LoginResult> => {
	if (!result.userId && !result.error) {
		throw new Error('A login method must specify a userId or an error');
	}

	const user = result.userId ? await Users.findOneById(result.userId) : null;
	const attempt = {
		type: result.type || 'unknown',
		allowed: !!(result.userId && !result.error),
		methodName,
		methodArguments: [...methodArgs],
		...(result.error ? { error: result.error } : {}),
		...(user ? { user } : {}),
	} as Attempt;

	const { connection } = invocation;
	await validateLogin(connection, attempt);

	if (!attempt.allowed || !result.userId) {
		await runOnLoginFailure(connection, attempt, context.onError);
		// oxlint-disable-next-line typescript/only-throw-error -- the attempt keeps whatever a handler or validator threw
		throw attempt.error;
	}

	const loggedIn = await loginUser(invocation, result.userId, context, result.stampedLoginToken);
	const ret = { ...loggedIn, ...result.options, type: attempt.type };
	await runOnLogin(connection, attempt, context.onError);
	return ret;
};

/**
 * The `login` method: logs the connection in with the first login handler that accepts the options.
 */
export const loginMethod = async (invocation: LoginInvocation, options: unknown, context: LoginContext): Promise<LoginResult> => {
	isLoginMethodOptions(options);
	return attemptLogin(invocation, 'login', [options], await runLoginHandlers(invocation, options, context), context);
};

/**
 * The `logout` method: forgets the connection's login token, on the connection and on its user, or on neither when the user's can't be removed.
 */
export const logoutMethod = async (
	invocation: LoginInvocation,
	{ onError, connectionTokens }: Pick<LoginContext, 'onError' | 'connectionTokens'>,
): Promise<void> => {
	const { connection, userId } = invocation;
	const token = connectionTokens.get(connection.id);
	connectionTokens.set(userId, connection, null, onError);
	if (token && userId) {
		try {
			await Users.unsetOneLoginTokenHashedOrPlain(userId, token);
		} catch (error) {
			connectionTokens.set(userId, connection, token, onError);
			throw error;
		}
	}
	await runOnLogout({ connection, userId }, onError);
	await invocation.setUserId?.(null);
};
