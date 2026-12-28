import { ClientSafeError } from '@rocket.chat/core-services';
import { Users } from '@rocket.chat/models';
import { convertFromDaysToMilliseconds } from '@rocket.chat/tools';

import type { LoginContext, LoginInvocation, LoginResult } from './attemptLogin.js';
import { attemptLogin } from './attemptLogin.js';
import type { LoginHandlerResult } from './handlers.js';
import { hashPassword } from './password.js';
import { isPassword, isToken } from './schemas.js';

export const PASSWORD_RESET_TOKEN_LIFETIME_MS = convertFromDaysToMilliseconds(3);
export const PASSWORD_ENROLL_TOKEN_LIFETIME_MS = convertFromDaysToMilliseconds(30);

const findUserByPasswordToken = async (token: string) => {
	const projection = { 'services.password': 1, 'emails': 1 } as const;
	const resetUser = await Users.findOneByPasswordResetToken(token, { projection });
	if (resetUser) {
		return { user: resetUser, record: resetUser.services?.password?.reset, isEnroll: false };
	}
	const enrollUser = await Users.findOneByPasswordEnrollToken(token, { projection });
	return { user: enrollUser, record: enrollUser?.services?.password?.enroll, isEnroll: true };
};

const setPasswordWithToken = async (invocation: LoginInvocation, args: unknown[], context: LoginContext): Promise<LoginHandlerResult> => {
	const [token, newPassword] = args;
	isToken(token);
	isPassword(newPassword);

	const { user, record, isEnroll } = await findUserByPasswordToken(token);
	const lifetime = isEnroll ? PASSWORD_ENROLL_TOKEN_LIFETIME_MS : PASSWORD_RESET_TOKEN_LIFETIME_MS;
	if (!user || !record || Date.now() - Number(record.when) > lifetime) {
		throw new ClientSafeError(403, 'Token expired');
	}

	const { email } = record;
	if (!user.emails?.some(({ address }) => address === email)) {
		return { userId: user._id, error: new ClientSafeError(403, 'Token has invalid email address') };
	}

	// The connection may be logged in as this user, and must outlive the removal of its token
	const { connection, userId: connectionUserId } = invocation;
	const { connectionTokens, onError } = context;
	const connectionToken = connectionTokens.get(connection.id);
	connectionTokens.set(user._id, connection, null, onError);

	const hash = await hashPassword(newPassword);
	try {
		const { matchedCount } = isEnroll
			? await Users.completePasswordEnroll(user._id, { token, email }, hash)
			: await Users.completePasswordReset(user._id, { token, email }, hash);
		if (matchedCount !== 1) {
			return { userId: user._id, error: new ClientSafeError(403, 'Invalid email') };
		}
		await Users.unsetLoginTokens(user._id);
	} catch (error) {
		connectionTokens.set(connectionUserId, connection, connectionToken ?? null, onError);
		throw error;
	}

	return { userId: user._id };
};

/**
 * The `resetPassword` method: sets a new password with the token of a reset or enrollment email, ending every session of the user, and logs in.
 * Even arguments it rejects count as a failed login attempt.
 */
export const resetPasswordMethod = async (invocation: LoginInvocation, args: unknown[], context: LoginContext): Promise<LoginResult> => {
	let result: LoginHandlerResult;
	try {
		result = await setPasswordWithToken(invocation, args, context);
	} catch (error) {
		result = { error };
	}
	return attemptLogin(invocation, 'resetPassword', args, { ...result, type: 'password' }, context);
};
