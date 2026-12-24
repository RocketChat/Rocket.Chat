import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import { SHA256 } from '@rocket.chat/sha256';
import bcrypt from 'bcrypt';

import type { LoginHandler } from './handlers.js';
import type { LoginUser } from './ILoginAttempt.js';
import { BCRYPT_ROUNDS } from './password.js';
import { isPasswordLoginOptions } from './schemas.js';

const credentialsError = () => new ClientSafeError(403, 'Something went wrong. Please check your credentials.');

/**
 * Finds the user a login names by id, username or email.
 */
const findUserByQuery = async (query: LoginUser): Promise<IUser | null> => {
	if ('id' in query) {
		return Users.findOneById(query.id);
	}
	if ('username' in query) {
		const username = query.username.trim();
		return username ? Users.findOneByUsernameIgnoringCase(username) : null;
	}
	const email = query.email.trim();
	return email ? Users.findOneByEmailAddress(email) : null;
};

const rehashPassword = async (userId: IUser['_id'], digest: string): Promise<void> => {
	await Users.setBcryptPasswordHash(userId, await bcrypt.hash(digest, BCRYPT_ROUNDS));
};

/**
 * Logs in with a password, moving the stored hash to the current bcrypt cost once it matches.
 */
export const passwordLoginHandler: LoginHandler = async (options, { onError }) => {
	if (!options.password) {
		return undefined;
	}
	isPasswordLoginOptions(options);

	const user = await findUserByQuery(options.user);
	const hash = user?.services?.password?.bcrypt;
	if (!user || !hash) {
		throw credentialsError();
	}

	const digest = typeof options.password === 'string' ? SHA256(options.password) : options.password.digest;
	if (!(await bcrypt.compare(digest, hash))) {
		return { userId: user._id, error: credentialsError() };
	}

	if (bcrypt.getRounds(hash) !== BCRYPT_ROUNDS) {
		setImmediate(() => rehashPassword(user._id, digest).catch((error) => onError('Exception in defer callback', error)));
	}

	return { userId: user._id };
};
