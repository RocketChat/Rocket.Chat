import { ClientSafeError } from '@rocket.chat/core-services';
import { Users } from '@rocket.chat/models';
import { getLoginExpirationInMs } from '@rocket.chat/tools';

import type { LoginHandler } from './handlers.js';
import { hashLoginToken } from './loginTokens.js';
import { isResumeToken } from './schemas.js';

// Tokens stored by old Meteor versions are unhashed, and some stamp `when` as a number
type ResumeToken = { hashedToken?: string; token?: string; when: Date | number };

/**
 * Logs in with a resume token, upgrading an unhashed token to a hashed one.
 */
export const resumeLoginHandler: LoginHandler = async (options, { loginExpirationInDays }) => {
	if (!options.resume) {
		return undefined;
	}
	const resume: unknown = options.resume;
	isResumeToken(resume);

	const hashedToken = hashLoginToken(resume);
	const user =
		(await Users.findOneByHashedResumeToken(hashedToken)) ?? (await Users.findOneByHashedOrPlainResumeToken(hashedToken, resume));
	if (!user) {
		return { error: new ClientSafeError(403, "You've been logged out by the server. Please log in again.") };
	}

	const tokens = (user.services?.resume?.loginTokens ?? []) as ResumeToken[];
	const hashed = tokens.find((token) => token.hashedToken === hashedToken);
	const token = hashed ?? tokens.find((token) => token.token === resume);
	if (!token) {
		throw new Error('The resume token disappeared from the user it was found on');
	}

	if (Date.now() >= new Date(token.when).getTime() + getLoginExpirationInMs(loginExpirationInDays)) {
		return { userId: user._id, error: new ClientSafeError(403, 'Your session has expired. Please log in again.') };
	}

	if (!hashed) {
		await Users.addHashedResumeToken(user._id, resume, { hashedToken, when: token.when });
		await Users.removePlainResumeToken(user._id, resume);
	}

	return { userId: user._id, stampedLoginToken: { token: resume, when: token.when } };
};
