import { after, before, describe, it, mock } from 'node:test';

import type { ILoginAttempt, LoginConnection } from '@rocket.chat/accounts';
import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const Accounts = {
	validateLoginAttempt: sinon.stub(),
	onLogin: sinon.stub(),
	onLoginFailure: sinon.stub(),
	onLogout: sinon.stub(),
};

const findOneById = sinon.stub();
const reportException = sinon.stub();

const unloadAccounts = () =>
	Object.keys(require.cache)
		.filter((id) => id.includes('/packages/accounts/'))
		.forEach((id) => delete require.cache[id]);

const connection = { id: 'connection-id' } as LoginConnection;
const makeAttempt = (): ILoginAttempt => ({
	type: 'password',
	allowed: true,
	methodName: 'login',
	methodArguments: [{ user: { username: 'john' }, password: 'secret' }],
	user: { _id: 'user-id' } as IUser,
	connection,
});

describe('meteorBridge', () => {
	let loginHooks: typeof import('@rocket.chat/accounts').loginHooks;
	let validate: (attempt: ILoginAttempt) => Promise<boolean>;
	let result: unknown;
	let rejection: unknown;

	before(async () => {
		mockModel('Users', { findOneById });
		mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts } });
		mock.module('../../error-handler/reportException', { exports: { reportException } });
		unloadAccounts();
		// oxlint-disable-next-line typescript/no-require-imports -- the registry is module state that lives outside the app, so the suite cache reset never clears it
		({ loginHooks } = require('@rocket.chat/accounts'));
		await import('./meteorBridge');
		loginHooks.validateLoginAttempt(() => result);
		loginHooks.validateLoginAttempt(() => {
			if (rejection) {
				throw rejection;
			}
			return true;
		});
		[[validate]] = Accounts.validateLoginAttempt.args;
	});

	after(() => {
		mock.restoreAll();
		unloadAccounts();
	});

	it('allows an attempt every validator passes', async () => {
		result = true;
		rejection = undefined;

		expect(await validate(makeAttempt())).to.be.true;
	});

	it("throws a validator's error", async () => {
		result = true;
		rejection = new ClientSafeError('error-blocked');

		await expect(validate(makeAttempt())).to.be.rejectedWith(rejection as Error);
	});

	it('throws Login forbidden when a validator returns a falsy value and no error was set', async () => {
		result = undefined;
		rejection = undefined;

		await expect(validate(makeAttempt())).to.be.rejectedWith(ClientSafeError, 'Login forbidden');
	});

	it('rejects without replacing an earlier error when a validator returns a falsy value', async () => {
		result = false;
		rejection = undefined;

		expect(await validate({ ...makeAttempt(), allowed: false, error: new ClientSafeError('error-earlier') })).to.be.false;
	});

	it('hands onLogin and onLoginFailure callbacks the attempt with its connection', async () => {
		const onLogin = sinon.stub();
		const onLoginFailure = sinon.stub();
		loginHooks.onLogin(onLogin);
		loginHooks.onLoginFailure(onLoginFailure);
		const [[onLoginAdapter]] = Accounts.onLogin.args;
		const [[onLoginFailureAdapter]] = Accounts.onLoginFailure.args;

		await onLoginAdapter(makeAttempt());
		await onLoginFailureAdapter({ ...makeAttempt(), allowed: false });

		expect(onLogin.firstCall.args[0]).to.deep.equal(makeAttempt());
		expect(onLogin.firstCall.args[0].connection).to.equal(connection);
		expect(onLoginFailure.firstCall.args[0]).to.deep.equal({ ...makeAttempt(), allowed: false });
		expect(onLoginFailure.firstCall.args[0].connection).to.equal(connection);
	});

	it('hands onLogout callbacks the logged-out user without fetching it again', async () => {
		const onLogout = sinon.stub();
		loginHooks.onLogout(onLogout);
		const [[onLogoutAdapter]] = Accounts.onLogout.args;
		const user = { _id: 'user-id' } as IUser;

		await onLogoutAdapter({ user, connection });

		expect(findOneById.called).to.be.false;
		expect(onLogout.calledOnceWithExactly({ user, connection })).to.be.true;
	});

	it("reports callback errors through the app's exception reporting", async () => {
		const err = new Error('boom');
		loginHooks.onLogin(() => {
			throw err;
		});
		const [[onLoginAdapter]] = Accounts.onLogin.args;

		await onLoginAdapter(makeAttempt());

		expect(reportException.calledWithExactly('Exception in onLogin callback', err)).to.be.true;
	});
});
