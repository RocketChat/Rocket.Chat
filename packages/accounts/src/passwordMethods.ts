import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import { convertFromDaysToMilliseconds } from '@rocket.chat/tools';

import type { LoginContext, LoginInvocation, LoginResult } from './attemptLogin.js';
import { attemptLogin } from './attemptLogin.js';
import type { LoginHandlerResult } from './handlers.js';
import type { ILoginAttempt } from './ILoginAttempt.js';
import { hashPassword, verifyPassword } from './password.js';
import { credentialsError } from './passwordHandler.js';
import { isForgotPasswordOptions, isLoginMethodOptions, isPassword, isToken } from './schemas.js';

// Compares like the collation of Users.findOneByEmailAddress
const emailCollator = new Intl.Collator('en', { sensitivity: 'accent' });

export const PASSWORD_RESET_TOKEN_LIFETIME_MS = convertFromDaysToMilliseconds(3);
export const PASSWORD_ENROLL_TOKEN_LIFETIME_MS = convertFromDaysToMilliseconds(30);
export const EMAIL_VERIFICATION_TOKEN_LIFETIME_MS = convertFromDaysToMilliseconds(3);

/**
 * Logs in with what `run` answers, so that even arguments it rejects count as a failed login attempt.
 */
const passwordLoginMethod = async (
	invocation: LoginInvocation,
	methodName: ILoginAttempt['methodName'],
	args: unknown[],
	context: LoginContext,
	run: () => LoginHandlerResult | Promise<LoginHandlerResult>,
): Promise<LoginResult> => {
	let result: LoginHandlerResult;
	try {
		result = await run();
	} catch (error) {
		result = { error };
	}
	return attemptLogin(invocation, methodName, args, { ...result, type: 'password' }, context);
};

const findUserByPasswordToken = async (token: string) => {
	const projection = { 'services.password': 1, 'emails': 1 } as const;
	const resetUser = await Users.findOneByPasswordResetToken(token, { projection });
	if (resetUser) {
		return { user: resetUser, record: resetUser.services?.password?.reset, isEnroll: false };
	}
	const enrollUser = await Users.findOneByPasswordEnrollToken(token, { projection });
	return { user: enrollUser, record: enrollUser?.services?.password?.enroll, isEnroll: true };
};

/**
 * The `resetPassword` method: sets a new password with the token of a reset or enrollment email, ending every session of the user, and logs in.
 */
export const resetPasswordMethod = (invocation: LoginInvocation, args: unknown[], context: LoginContext): Promise<LoginResult> =>
	passwordLoginMethod(invocation, 'resetPassword', args, context, async () => {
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
		context.onPasswordReset?.(user._id);

		return { userId: user._id };
	});

/**
 * The `verifyEmail` method: verifies the address a verification email was sent to, and logs in.
 */
export const verifyEmailMethod = (invocation: LoginInvocation, args: unknown[], context: LoginContext): Promise<LoginResult> =>
	passwordLoginMethod(invocation, 'verifyEmail', args, context, async () => {
		const [token] = args;
		isToken(token);

		const user = await Users.findOneByEmailVerificationToken(token, {
			projection: { 'services.email.verificationTokens': 1, 'emails': 1 },
		});
		if (!user) {
			throw new ClientSafeError(403, 'Verify email link expired');
		}

		const expired = { userId: user._id, error: new ClientSafeError(403, 'Verify email link expired') };
		const record = user.services?.email?.verificationTokens?.find((record) => record.token === token);
		if (!record || !(Date.now() - new Date(record.when).getTime() <= EMAIL_VERIFICATION_TOKEN_LIFETIME_MS)) {
			return expired;
		}

		const { address } = record;
		const emailIndex = user.emails?.findIndex((email) => email.address === address) ?? -1;
		if (emailIndex === -1) {
			return { userId: user._id, error: new ClientSafeError(403, 'Verify email link is for unknown address') };
		}

		const { matchedCount } = await Users.verifyEmailByToken(user._id, { token, address }, emailIndex);
		return matchedCount === 1 ? { userId: user._id } : expired;
	});

/**
 * The `createUser` method, which only refuses: accounts are created over REST.
 */
export const createUserMethod = (invocation: LoginInvocation, args: unknown[], context: LoginContext): Promise<LoginResult> =>
	passwordLoginMethod(invocation, 'createUser', args, context, () => {
		isLoginMethodOptions(args[0]);
		return { error: new ClientSafeError(403, 'Signups forbidden') };
	});

/**
 * The `changePassword` method: replaces the password of the logged-in user, who must know the old one, and ends their other sessions.
 */
export const changePasswordMethod = async (
	{ connection, userId }: LoginInvocation,
	oldPassword: unknown,
	newPassword: unknown,
	{ connectionTokens }: Pick<LoginContext, 'connectionTokens'>,
): Promise<{ passwordChanged: true }> => {
	isPassword(oldPassword);
	isPassword(newPassword);

	if (!userId) {
		throw new ClientSafeError(401, 'Must be logged in');
	}

	const user = await Users.findOneById(userId, { projection: { 'services.password.bcrypt': 1 } });
	const currentHash = user?.services?.password?.bcrypt;
	if (!currentHash || !(await verifyPassword(oldPassword, currentHash))) {
		throw credentialsError();
	}

	const connectionToken = connectionTokens.get(connection.id);
	await Users.changePasswordKeepingToken(userId, await hashPassword(newPassword), connectionToken);
	return { passwordChanged: true };
};

/**
 * The `forgotPassword` method: mails a password reset link, never disclosing whether the email is known.
 */
export const forgotPasswordMethod = async (
	options: unknown,
	sendResetPasswordEmail: (userId: IUser['_id'], email?: string) => Promise<void>,
): Promise<void> => {
	isForgotPasswordOptions(options);

	const email = options.email.trim();
	const user = email ? await Users.findOneByEmailAddress(email, { projection: { emails: 1 } }) : null;
	if (!user) {
		return;
	}

	const matched = user.emails?.find(({ address }) => emailCollator.compare(address, email) === 0);
	await sendResetPasswordEmail(user._id, matched?.address);
};
