import type { LoginInvocation } from '@rocket.chat/accounts';
import { loginMethod, logoutMethod } from '@rocket.chat/accounts';
import { Meteor } from 'meteor/meteor';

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
