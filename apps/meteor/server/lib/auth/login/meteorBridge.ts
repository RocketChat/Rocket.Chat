// Meteor's accounts code still runs the password and token methods, so its hooks and connection login tokens are Rocket.Chat's.
import type { ILoginAttempt } from '@rocket.chat/accounts';
import {
	getConnectionLoginToken,
	runOnLogin,
	runOnLoginFailure,
	runOnLogout,
	setConnectionLoginToken,
	stopConnectionLoginTokenWatcher,
	validateLogin,
} from '@rocket.chat/accounts';
import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { Accounts } from 'meteor/accounts-base';

import { onError } from './loginContext';

Accounts._getLoginToken = getConnectionLoginToken;
Accounts._setLoginToken = (userId, connection, hashedToken) => setConnectionLoginToken(userId, connection, hashedToken, onError);
Accounts._removeTokenFromConnection = stopConnectionLoginTokenWatcher;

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
