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
import { Accounts } from 'meteor/accounts-base';
import { Meteor } from 'meteor/meteor';

import { sendResetPasswordEmail } from '../accountEmails';
import { expireLoginTokens } from '../expireLoginTokens';
import { getLoginContext, onError } from './loginContext';

type AccountMethod = (invocation: LoginInvocation, args: unknown[], context: LoginContext) => unknown;

const installAccountMethod = (name: string, method: AccountMethod): void => {
	if (!Meteor.server.method_handlers[name]) {
		throw new Error(`There is no Meteor method named ${name} to replace`);
	}
	Meteor.server.method_handlers[name] = function (this: Meteor.MethodThisType, ...args: unknown[]) {
		return method(this as LoginInvocation, args, getLoginContext());
	};
};

installAccountMethod('login', (invocation, [options], context) => loginMethod(invocation, options, context));
installAccountMethod('logout', (invocation, _args, context) => logoutMethod(invocation, context));
installAccountMethod('resetPassword', resetPasswordMethod);
installAccountMethod('verifyEmail', verifyEmailMethod);
installAccountMethod('createUser', createUserMethod);
installAccountMethod('changePassword', (invocation, [oldPassword, newPassword], context) =>
	changePasswordMethod(invocation, oldPassword, newPassword, context),
);
installAccountMethod('forgotPassword', (_invocation, [options]) => forgotPasswordMethod(options, sendResetPasswordEmail));
installAccountMethod('getNewToken', (invocation, _args, context) => getNewTokenMethod(invocation, context));
installAccountMethod('removeOtherTokens', (invocation, _args, context) => removeOtherTokensMethod(invocation, context));
installAccountMethod('logoutAllClients', (invocation, _args, context) => logoutAllClientsMethod(invocation, context));

clearInterval(Accounts.expireTokenInterval);
startTokenExpiry(expireLoginTokens, onError);
