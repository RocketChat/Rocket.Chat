import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();
const loginMethod = sandbox.stub();
const logoutMethod = sandbox.stub();
const methodHandlers: Record<string, (this: unknown, ...args: unknown[]) => unknown> = {};

describe('account methods', () => {
	const load = () => {
		delete require.cache[require.resolve('./methods')];
		// oxlint-disable-next-line @typescript-eslint/no-require-imports -- each test installs the methods again on a fresh method_handlers
		require('./methods');
	};

	let context: ReturnType<typeof import('./loginContext').getLoginContext>;

	before(async () => {
		const accounts = await import('@rocket.chat/accounts');
		mock.module('@rocket.chat/accounts', { exports: { ...accounts, loginMethod, logoutMethod } });
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: { server: { method_handlers: methodHandlers } } } });
		mock.module('../../error-handler/reportException', { exports: { reportException: sinon.stub() } });
		mock.module('../../../settings', {
			exports: { settings: { get: (id: string) => (id === 'Accounts_LoginExpiration' ? 30 : undefined) } },
		});
		context = (await import('./loginContext')).getLoginContext();
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sandbox.reset();
		methodHandlers.login = sinon.stub();
		methodHandlers.logout = sinon.stub();
	});

	it("replaces Meteor's login and logout with loginMethod and logoutMethod", async () => {
		load();
		const invocation = { connection: { id: 'connection-id' }, userId: null, setUserId: sinon.stub() };

		await methodHandlers.login.call(invocation, { resume: 'token' });
		await methodHandlers.logout.call(invocation);

		sinon.assert.calledOnceWithExactly(loginMethod, invocation, { resume: 'token' }, context);
		sinon.assert.calledOnceWithExactly(logoutMethod, invocation, context);
	});

	it('refuses to install a method Meteor does not have', async () => {
		delete methodHandlers.logout;

		expect(load).to.throw(Error, 'There is no Meteor method named logout to replace');
	});
});
