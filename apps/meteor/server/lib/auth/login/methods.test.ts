import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();
const accountMethods = {
	loginMethod: sandbox.stub(),
	logoutMethod: sandbox.stub(),
	resetPasswordMethod: sandbox.stub(),
	verifyEmailMethod: sandbox.stub(),
	createUserMethod: sandbox.stub(),
	changePasswordMethod: sandbox.stub(),
	forgotPasswordMethod: sandbox.stub(),
	getNewTokenMethod: sandbox.stub(),
	removeOtherTokensMethod: sandbox.stub(),
	logoutAllClientsMethod: sandbox.stub(),
};
const sendResetPasswordEmail = sandbox.stub();
const startTokenExpiry = sandbox.stub();
const expireLoginTokens = sandbox.stub();
const methodHandlers: Record<string, (this: unknown, ...args: unknown[]) => unknown> = {};

describe('account methods', () => {
	const load = () => {
		delete require.cache[require.resolve('./methods')];
		// oxlint-disable-next-line @typescript-eslint/no-require-imports -- each test installs the methods again on a fresh method_handlers
		require('./methods');
	};

	let context: ReturnType<typeof import('./loginContext').getLoginContext>;
	let meteorExpiry: NodeJS.Timeout;

	before(async () => {
		const accounts = await import('@rocket.chat/accounts');
		mock.module('@rocket.chat/accounts', { exports: { ...accounts, ...accountMethods, startTokenExpiry } });
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: { server: { method_handlers: methodHandlers } } } });
		meteorExpiry = setInterval(() => undefined, 60_000);
		mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts: { expireTokenInterval: meteorExpiry } } });
		mock.module('../expireLoginTokens', { exports: { expireLoginTokens } });
		mock.module('../accountEmails', { exports: { sendResetPasswordEmail } });
		mock.module('../../error-handler/reportException', { exports: { reportException: sinon.stub() } });
		mock.module('../../../settings', {
			exports: { settings: { get: (id: string) => (id === 'Accounts_LoginExpiration' ? 30 : undefined) } },
		});
		context = (await import('./loginContext')).getLoginContext();
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sandbox.reset();
		for (const name of Object.keys(accountMethods)) {
			methodHandlers[name.replace(/Method$/, '')] = sinon.stub();
		}
	});

	it("replaces Meteor's account methods with those of @rocket.chat/accounts", async () => {
		load();
		const invocation = { connection: { id: 'connection-id' }, userId: null, setUserId: sinon.stub() };

		await methodHandlers.login.call(invocation, { resume: 'token' });
		await methodHandlers.logout.call(invocation);
		await methodHandlers.resetPassword.call(invocation, 'token', 'password');
		await methodHandlers.verifyEmail.call(invocation, 'token');
		await methodHandlers.createUser.call(invocation, { username: 'john' });
		await methodHandlers.changePassword.call(invocation, 'old', 'new');
		await methodHandlers.forgotPassword.call(invocation, { email: 'john@example.com' });
		await methodHandlers.getNewToken.call(invocation);
		await methodHandlers.removeOtherTokens.call(invocation);
		await methodHandlers.logoutAllClients.call(invocation);

		sinon.assert.calledOnceWithExactly(accountMethods.loginMethod, invocation, { resume: 'token' }, context);
		sinon.assert.calledOnceWithExactly(accountMethods.logoutMethod, invocation, context);
		sinon.assert.calledOnceWithExactly(accountMethods.resetPasswordMethod, invocation, ['token', 'password'], context);
		sinon.assert.calledOnceWithExactly(accountMethods.verifyEmailMethod, invocation, ['token'], context);
		sinon.assert.calledOnceWithExactly(accountMethods.createUserMethod, invocation, [{ username: 'john' }], context);
		sinon.assert.calledOnceWithExactly(accountMethods.changePasswordMethod, invocation, 'old', 'new', context);
		sinon.assert.calledOnceWithExactly(accountMethods.forgotPasswordMethod, { email: 'john@example.com' }, sendResetPasswordEmail);
		sinon.assert.calledOnceWithExactly(accountMethods.getNewTokenMethod, invocation, context);
		sinon.assert.calledOnceWithExactly(accountMethods.removeOtherTokensMethod, invocation, context);
		sinon.assert.calledOnceWithExactly(accountMethods.logoutAllClientsMethod, invocation, context);
	});

	it("runs the token expiry in place of Meteor's", () => {
		load();

		expect((meteorExpiry as NodeJS.Timeout & { _destroyed: boolean })._destroyed).to.be.true;
		sinon.assert.calledOnceWithExactly(startTokenExpiry, expireLoginTokens, context.onError);
	});

	it('refuses to install a method Meteor does not have', async () => {
		delete methodHandlers.logout;

		expect(load).to.throw(Error, 'There is no Meteor method named logout to replace');
	});
});
