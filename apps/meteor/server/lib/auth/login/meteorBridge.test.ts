import { after, before, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import type { ILoginAttempt } from '../ILoginAttempt';
import type { LoginConnection } from './hooks';

const Accounts = {
	validateLoginAttempt: sinon.stub(),
	onLogin: sinon.stub(),
	onLoginFailure: sinon.stub(),
	onLogout: sinon.stub(),
};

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
	let validate: (attempt: ILoginAttempt) => Promise<boolean>;
	let result: unknown;
	let rejection: unknown;

	before(async () => {
		mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts } });
		mock.module('../../error-handler/reportException', { exports: { reportException: sinon.stub() } });
		const { loginHooks } = await import('./hooks');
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

	after(() => mock.restoreAll());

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
});
