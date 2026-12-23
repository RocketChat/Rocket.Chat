import { after, before, describe, it, mock } from 'node:test';
import { pathToFileURL } from 'node:url';

import type { ILoginAttempt } from '@rocket.chat/accounts';
import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const Accounts = {
	validateLoginAttempt: sinon.stub(),
	onLogin: sinon.stub(),
	onLoginFailure: sinon.stub(),
	onLogout: sinon.stub(),
	_runLoginHandlers: undefined as ((invocation: unknown, options: Record<string, unknown>) => Promise<unknown>) | undefined,
	_getLoginToken: undefined as unknown,
	_setLoginToken: undefined as
		| ((userId: string, connection: { id: string; close(): void }, hashedToken: string | null) => void)
		| undefined,
	_removeTokenFromConnection: undefined as unknown,
};

const settingsGet = sinon.stub();

const findOneById = sinon.stub();
const reportException = sinon.stub();

const connection = { id: 'connection-id' } as IMethodConnection;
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
	let registerLoginHandler: typeof import('@rocket.chat/accounts').registerLoginHandler;
	let accounts: typeof import('@rocket.chat/accounts');
	let validate: (attempt: ILoginAttempt) => Promise<boolean>;
	let result: unknown;
	let rejection: unknown;

	before(async () => {
		mockModel('Users', { findOneById });
		mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts } });
		mock.module('../../error-handler/reportException', { exports: { reportException } });
		mock.module('../../../settings', { exports: { settings: { get: settingsGet } } });
		accounts = await import(`${pathToFileURL(require.resolve('@rocket.chat/accounts')).href}?suite=meteorBridge`);
		mock.module('@rocket.chat/accounts', { exports: accounts });
		({ loginHooks, registerLoginHandler } = accounts);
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

	it('runs the login handlers with the invocation, the error reporter and the login expiration setting', async () => {
		settingsGet.withArgs('Accounts_LoginExpiration').returns(30);
		const handler = sinon.stub().returns({ userId: 'user-id' });
		registerLoginHandler('bridge', handler);
		const invocation = { connection };
		const options = { bridge: true };

		expect(await Accounts._runLoginHandlers?.(invocation, options)).to.deep.equal({ userId: 'user-id', type: 'bridge' });
		expect(handler.calledOn(invocation)).to.be.true;
		const [[receivedOptions, { onError, loginExpirationInDays }]] = handler.args;
		expect(receivedOptions).to.equal(options);
		expect(loginExpirationInDays).to.equal(30);

		const err = new Error('boom');
		const logError = sinon.stub(Logger.prototype, 'error');
		try {
			onError('Exception in defer callback', err);
		} finally {
			logError.restore();
		}
		expect(logError.calledWithExactly({ msg: 'Exception in defer callback', err })).to.be.true;
		expect(reportException.calledWithExactly('Exception in defer callback', err)).to.be.true;
	});

	it("keeps connection login tokens in Rocket.Chat's store", () => {
		expect(Accounts._getLoginToken).to.equal(accounts.getConnectionLoginToken);
		expect(Accounts._removeTokenFromConnection).to.equal(accounts.stopConnectionLoginTokenWatcher);

		const bridged = { id: 'bridged-connection', close: sinon.stub() };
		accounts.registerConnection(bridged);
		accounts.seedConnectionLoginToken(bridged, 'hashed');
		Accounts._setLoginToken?.('user-id', bridged, null);

		expect(accounts.getConnectionLoginToken('bridged-connection')).to.be.undefined;
		accounts.releaseConnection('bridged-connection');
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

	it("logs callback errors and reports them through the app's exception reporting", async () => {
		const err = new Error('boom');
		const [onLoginAdapter, onLoginFailureAdapter, onLogoutAdapter] = [Accounts.onLogin, Accounts.onLoginFailure, Accounts.onLogout].map(
			(stub) => stub.args[0][0],
		);
		const logError = sinon.stub(Logger.prototype, 'error');
		loginHooks.onLogin(sinon.stub().throws(err));
		loginHooks.onLoginFailure(sinon.stub().rejects(err));
		loginHooks.onLogout(sinon.stub().rejects(err));

		try {
			await onLoginAdapter(makeAttempt());
			await onLoginFailureAdapter({ ...makeAttempt(), allowed: false });
			await onLogoutAdapter({ connection });
			await new Promise((resolve) => setImmediate(resolve));
		} finally {
			logError.restore();
		}

		for (const hook of ['onLogin', 'onLoginFailure', 'onLogout']) {
			const msg = `Exception in ${hook} callback`;
			expect(logError.calledWithExactly({ msg, err })).to.be.true;
			expect(reportException.calledWithExactly(msg, err)).to.be.true;
		}
	});
});
