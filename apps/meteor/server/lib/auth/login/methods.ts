import type { LoginContext, LoginInvocation } from '@rocket.chat/accounts';
import { loginMethod, logoutMethod, resetPasswordMethod, startTokenExpiry } from '@rocket.chat/accounts';

import { registerUntracedMethod } from '../../methods/invokeMethod';
import { connectionTokens } from '../../realtime/sessions';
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

/** @deprecated use `POST /v1/login` */
registerAccountMethod('login', (invocation, [options], context) => loginMethod(invocation, options, context));
/** @deprecated use `POST /v1/logout` */
registerAccountMethod('logout', (invocation, _args, context) => logoutMethod(invocation, context));
/** @deprecated to be replaced by a REST endpoint, which the password reset page needs first */
registerAccountMethod('resetPassword', resetPasswordMethod);

startTokenExpiry(expireLoginTokens, onError);
