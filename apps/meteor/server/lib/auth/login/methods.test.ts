import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import type { MethodContext } from '../../methods/invokeMethod';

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
const connectionTokens = { seed: sandbox.stub() };
const methods = new Map<string, (context: MethodContext, params: unknown[]) => unknown>();

const importMethods = async (enableDeprecated: boolean) => {
	methods.clear();
	sandbox.resetHistory();
	if (enableDeprecated) {
		process.env.ENABLE_DEPRECATED_ACCOUNT_METHODS = 'true';
	}
	const accounts = await import('@rocket.chat/accounts');
	mock.module('@rocket.chat/accounts', { exports: { ...accounts, ...accountMethods, startTokenExpiry } });
	mock.module('../../methods/invokeMethod', {
		exports: { registerUntracedMethod: (name: string, handler: Parameters<typeof methods.set>[1]) => methods.set(name, handler) },
	});
	mock.module('../../realtime/sessions', { exports: { connectionTokens } });
	mock.module('../accountEmails', { exports: { sendResetPasswordEmail } });
	mock.module('../../error-handler/reportException', { exports: { reportException: sinon.stub() } });
	mock.module('../../../settings', {
		exports: { settings: { get: (id: string) => (id === 'Accounts_LoginExpiration' ? 30 : undefined) } },
	});
	const context = (await import('./loginContext')).getLoginContext();
	await import('./methods');
	return context;
};

const restore = () => {
	delete process.env.ENABLE_DEPRECATED_ACCOUNT_METHODS;
	mock.restoreAll();
};

describe('account methods without ENABLE_DEPRECATED_ACCOUNT_METHODS', () => {
	before(() => importMethods(false));

	after(restore);

	it('registers only login, logout and resetPassword', () => {
		expect([...methods.keys()]).to.deep.equal(['login', 'logout', 'resetPassword']);
	});
});

describe('account methods with ENABLE_DEPRECATED_ACCOUNT_METHODS', () => {
	let context: Awaited<ReturnType<typeof importMethods>>;

	before(async () => {
		context = await importMethods(true);
	});

	after(restore);

	it('starts the token expiry', () => {
		sinon.assert.calledOnceWithExactly(startTokenExpiry, context.onError);
	});

	it('runs the methods of @rocket.chat/accounts as the caller', async () => {
		const connection = { id: 'connection-id', close: () => undefined, clientAddress: '127.0.0.1', httpHeaders: {} };
		const call = (name: string, ...params: unknown[]) => methods.get(name)?.({ userId: 'john-id', token: 'hashed', connection }, params);
		const invocation = { connection, userId: 'john-id' };

		await call('login', { resume: 'token' });
		await call('logout');
		await call('resetPassword', 'token', 'password');
		await call('verifyEmail', 'token');
		await call('createUser', { username: 'john' });
		await call('changePassword', 'old', 'new');
		await call('forgotPassword', { email: 'john@example.com' });
		await call('getNewToken');
		await call('removeOtherTokens');
		await call('logoutAllClients');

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
		sinon.assert.alwaysCalledWithExactly(connectionTokens.seed, connection, 'hashed');
		sinon.assert.callOrder(connectionTokens.seed, accountMethods.loginMethod);
	});

	it('has no connection token to keep for a call without a connection', async () => {
		connectionTokens.seed.resetHistory();
		await methods.get('forgotPassword')?.({ connection: null }, [{ email: 'john@example.com' }]);
		sinon.assert.notCalled(connectionTokens.seed);
	});
});
