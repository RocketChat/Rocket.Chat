import type { LoginInvocation } from '@rocket.chat/accounts';
import {
	changePasswordMethod,
	createUserMethod,
	forgotPasswordMethod,
	loginMethod,
	logoutMethod,
	resetPasswordMethod,
	verifyEmailMethod,
} from '@rocket.chat/accounts';
import { Meteor } from 'meteor/meteor';

import { sendResetPasswordEmail } from '../accountEmails';
import { getLoginContext } from './loginContext';

const installAccountMethod = (name: string, fn: (this: Meteor.MethodThisType, ...args: any[]) => unknown): void => {
	if (!Meteor.server.method_handlers[name]) {
		throw new Error(`There is no Meteor method named ${name} to replace`);
	}
	Meteor.server.method_handlers[name] = fn;
};

installAccountMethod('login', function (options: unknown) {
	return loginMethod(this as LoginInvocation, options, getLoginContext());
});

installAccountMethod('logout', function () {
	return logoutMethod(this as LoginInvocation, getLoginContext());
});

installAccountMethod('resetPassword', function (...args: unknown[]) {
	return resetPasswordMethod(this as LoginInvocation, args, getLoginContext());
});

installAccountMethod('verifyEmail', function (...args: unknown[]) {
	return verifyEmailMethod(this as LoginInvocation, args, getLoginContext());
});

installAccountMethod('createUser', function (...args: unknown[]) {
	return createUserMethod(this as LoginInvocation, args, getLoginContext());
});

installAccountMethod('changePassword', function (oldPassword: unknown, newPassword: unknown) {
	return changePasswordMethod(this as LoginInvocation, oldPassword, newPassword, getLoginContext());
});

installAccountMethod('forgotPassword', (options: unknown) => forgotPasswordMethod(options, sendResetPasswordEmail));
