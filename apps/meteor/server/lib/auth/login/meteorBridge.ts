// Meteor's accounts code still runs the login methods, so its hooks hand every attempt and logout to Rocket.Chat's.
import type { ILoginAttempt } from '@rocket.chat/accounts';
import { runOnLogin, runOnLoginFailure, runOnLogout, validateLogin } from '@rocket.chat/accounts';
import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { Accounts } from 'meteor/accounts-base';

import { reportException } from '../../error-handler/reportException';

const logger = new Logger('LoginHooks');

const onError = (message: string, error: unknown): void => {
	logger.error({ msg: message, err: error });
	reportException(message, error);
};

Accounts.validateLoginAttempt(async ({ connection, ...attempt }: ILoginAttempt) => {
	const before = attempt.error;
	await validateLogin(connection, attempt);
	// oxlint-disable-next-line typescript/only-throw-error -- validators may throw any value, though none of ours throws a falsy one
	if (attempt.error !== before) throw attempt.error;
	return attempt.allowed;
});
Accounts.onLogin(({ connection, ...attempt }: ILoginAttempt) => runOnLogin(connection, attempt, onError));
Accounts.onLoginFailure(({ connection, ...attempt }: ILoginAttempt) => runOnLoginFailure(connection, attempt, onError));
Accounts.onLogout(({ user, connection }: { user?: IUser; connection: IMethodConnection }) =>
	runOnLogout({ connection, userId: user?._id, user }, onError),
);
