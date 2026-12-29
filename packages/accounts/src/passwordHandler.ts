import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import bcrypt from 'bcrypt';

import type { LoginHandler } from './handlers.js';
import type { LoginUser } from './ILoginAttempt.js';
import type { Password } from './password.js';
import { BCRYPT_ROUNDS, hashPassword, verifyPassword } from './password.js';
import { isPasswordLoginOptions } from './schemas.js';

export const credentialsError = () => new ClientSafeError(403, 'Something went wrong. Please check your credentials.');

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

const rehashPassword = async (userId: IUser['_id'], password: Password): Promise<void> => {
	await Users.setBcryptPasswordHash(userId, await hashPassword(password));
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

	const { password } = options;
	if (!(await verifyPassword(password, hash))) {
		return { userId: user._id, error: credentialsError() };
	}

	if (bcrypt.getRounds(hash) !== BCRYPT_ROUNDS) {
		setImmediate(() => rehashPassword(user._id, password).catch((error) => onError('Exception in defer callback', error)));
	}

	return { userId: user._id };
};
