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
import { getLoginContext, onError } from './loginContext';

type AccountMethod = (invocation: LoginInvocation, args: unknown[], context: LoginContext) => Promise<unknown>;

const registerAccountMethod = (name: string, method: AccountMethod): void =>
	registerUntracedMethod(name, async ({ userId, token, connection }, params) => {
		if (connection) {
			connectionTokens.seed(connection, token);
		}
		return method({ connection, userId: userId ?? null } as LoginInvocation, params, getLoginContext());
	});

/** @deprecated use `POST /v1/login` */
registerAccountMethod('login', (invocation, [options], context) => loginMethod(invocation, options, context));
/** @deprecated use `POST /v1/logout` */
registerAccountMethod('logout', (invocation, _args, context) => logoutMethod(invocation, context));
/** @deprecated use `POST /v1/users.resetPassword` */
registerAccountMethod('resetPassword', resetPasswordMethod);

startTokenExpiry(onError);

if (['yes', 'true'].includes(String(process.env.ENABLE_DEPRECATED_ACCOUNT_METHODS).toLowerCase())) {
	/** @deprecated use `POST /v1/users.verifyEmail` */
	registerAccountMethod('verifyEmail', verifyEmailMethod);
	/** @deprecated use `POST /v1/users.register` */
	registerAccountMethod('createUser', createUserMethod);
	/** @deprecated use `POST /v1/users.updateOwnBasicInfo` */
	registerAccountMethod('changePassword', (invocation, [oldPassword, newPassword], context) =>
		changePasswordMethod(invocation, oldPassword, newPassword, context),
	);
	/** @deprecated use `POST /v1/users.forgotPassword` */
	registerAccountMethod('forgotPassword', (_invocation, [options]) => forgotPasswordMethod(options, sendResetPasswordEmail));
	/** @deprecated has no REST replacement */
	registerAccountMethod('getNewToken', (invocation, _args, context) => getNewTokenMethod(invocation, context));
	/** @deprecated use `POST /v1/users.removeOtherTokens` */
	registerAccountMethod('removeOtherTokens', (invocation, _args, context) => removeOtherTokensMethod(invocation, context));
	/** @deprecated use `POST /v1/users.removeOtherTokens`, which keeps the caller's token */
	registerAccountMethod('logoutAllClients', (invocation, _args, context) => logoutAllClientsMethod(invocation, context));
}
