import type { LoginContext, LoginInvocation } from '@rocket.chat/accounts';
import {
	changePasswordMethod,
	createUserMethod,
	forgotPasswordMethod,
	getNewTokenMethod,
	loginMethod,
	logoutAllClientsMethod,
	logoutMethod,
	removeOtherTokensMethod,
	resetPasswordMethod,
	startTokenExpiry,
	verifyEmailMethod,
} from '@rocket.chat/accounts';

import { registerUntracedMethod } from '../../methods/invokeMethod';
import { connectionTokens } from '../../realtime/sessions';
import { sendResetPasswordEmail } from '../accountEmails';
import { expireLoginTokens } from '../expireLoginTokens';
import { getLoginContext, onError } from './loginContext';

type AccountMethod = (invocation: LoginInvocation, args: unknown[], context: LoginContext) => Promise<unknown>;

const registerAccountMethod = (name: string, method: AccountMethod): void =>
	registerUntracedMethod(name, async ({ userId, token, connection }, params) => {
		if (connection) {
			connectionTokens.seed(connection, token);
		}
		return method({ connection, userId: userId ?? null } as LoginInvocation, params, getLoginContext());
	});

registerAccountMethod('login', (invocation, [options], context) => loginMethod(invocation, options, context));
registerAccountMethod('logout', (invocation, _args, context) => logoutMethod(invocation, context));
registerAccountMethod('resetPassword', resetPasswordMethod);
registerAccountMethod('verifyEmail', verifyEmailMethod);
registerAccountMethod('createUser', createUserMethod);
registerAccountMethod('changePassword', (invocation, [oldPassword, newPassword], context) =>
	changePasswordMethod(invocation, oldPassword, newPassword, context),
);
registerAccountMethod('forgotPassword', (_invocation, [options]) => forgotPasswordMethod(options, sendResetPasswordEmail));
registerAccountMethod('getNewToken', (invocation, _args, context) => getNewTokenMethod(invocation, context));
registerAccountMethod('removeOtherTokens', (invocation, _args, context) => removeOtherTokensMethod(invocation, context));
registerAccountMethod('logoutAllClients', (invocation, _args, context) => logoutAllClientsMethod(invocation, context));

startTokenExpiry(expireLoginTokens, onError);
