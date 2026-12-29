import { createRequire } from 'node:module';
import { before, beforeEach, describe, it } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import type { LoginHandlerResult } from './handlers.js';
import type { ILoginAttempt } from './ILoginAttempt.js';
import { isLoginAttempt } from './ILoginAttempt.js';
import { hashLoginToken } from './loginTokens.js';
import { LoginValidationError } from './schemas.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const DAY = 24 * 60 * 60 * 1000;

const user = { _id: 'user-id', username: 'john' } as IUser;
const findOneById = sinon.stub();
const addLoginToken = sinon.stub();
const unsetOneLoginTokenHashedOrPlain = sinon.stub();

const validator = sinon.stub();
const onLogin = sinon.stub();
const onLoginFailure = sinon.stub();
const onLogout = sinon.stub();
const onError = sinon.stub();
const connectionTokens = { get: sinon.stub(), set: sinon.stub() };
const context = { onError, loginExpirationInDays: 30, connectionTokens };

let handlerResult: LoginHandlerResult | undefined;
let lastId = 0;

describe('login attempts', () => {
	let accounts: typeof import('./index.js');
	let connection: IMethodConnection;
	let setUserId: sinon.SinonStub;
	let invocation: { connection: IMethodConnection; userId: string | null; setUserId: sinon.SinonStub };

	const logIn = (options: unknown) => accounts.loginMethod(invocation, options, context);

	before(async () => {
		mockModel('Users', { findOneById, addLoginToken, unsetOneLoginTokenHashedOrPlain });
		accounts = await import('./index.js');
		accounts.registerLoginHandler('test', (options) => (options.test ? handlerResult : undefined));
		accounts.loginHooks.validateLoginAttempt(validator);
		accounts.loginHooks.onLogin(onLogin);
		accounts.loginHooks.onLoginFailure(onLoginFailure);
		accounts.loginHooks.onLogout(onLogout);
	});

	beforeEach(() => {
		sinon.resetHistory();
		sinon.resetBehavior();
		findOneById.resolves(user);
		validator.returns(true);
		handlerResult = { userId: user._id };
		connection = { id: `connection-${++lastId}`, close: sinon.stub(), onClose: sinon.stub(), clientAddress: '', httpHeaders: {} };
		setUserId = sinon.stub();
		invocation = { connection, userId: null, setUserId };
	});

	describe('loginMethod', () => {
		it('throws before any handler or hook when the first argument is not a plain object', async () => {
			for (const options of ['options', null, new Date(), [{ test: true }]]) {
				expect(await logIn(options).catch((e: unknown) => e)).to.be.instanceOf(LoginValidationError);
			}

			expect(findOneById.called).to.be.false;
			expect(validator.called).to.be.false;
			expect(onLoginFailure.called).to.be.false;
		});

		it('hands the hooks an attempt that carries the user and the options', async () => {
			await logIn({ test: true });

			const [attempt] = validator.firstCall.args as [ILoginAttempt];
			expect(attempt).to.deep.include({
				type: 'test',
				allowed: true,
				methodName: 'login',
				methodArguments: [{ test: true }],
				user,
			});
			expect(attempt.connection).to.equal(connection);
			expect(onLogin.calledOnce).to.be.true;
		});

		it('inserts a new login token and returns it with its expiry', async () => {
			const result = await logIn({ test: true });

			sinon.assert.calledOnceWithExactly(addLoginToken, user._id, { hashedToken: hashLoginToken(result.token), when: sinon.match.date });
			const [, { when }] = addLoginToken.firstCall.args as [string, { when: Date }];
			expect(result).to.deep.equal({ id: user._id, token: result.token, tokenExpires: new Date(when.getTime() + 30 * DAY), type: 'test' });
		});

		it('reuses a stamped token, computing its expiry from a Date or a numeric when', async () => {
			for (const when of [new Date('2026-01-01T00:00:00Z'), Date.parse('2026-01-01T00:00:00Z')]) {
				handlerResult = { userId: user._id, stampedLoginToken: { token: 'stamped', when } };

				const result = await logIn({ test: true });

				expect(result).to.include({ token: 'stamped' });
				expect(result.tokenExpires).to.deep.equal(new Date(Date.parse('2026-01-01T00:00:00Z') + 30 * DAY));
			}
			expect(addLoginToken.called).to.be.false;
		});

		it("merges the handler's options into the result, keeping the attempt's type", async () => {
			handlerResult = { userId: user._id, type: 'test', options: { custom: 'value', type: 'other' } };

			expect(await logIn({ test: true })).to.include({ custom: 'value', type: 'test' });
		});

		it('sets the connection login token before the user, then runs onLogin', async () => {
			handlerResult = { userId: user._id, stampedLoginToken: { token: 'stamped', when: new Date() } };

			await logIn({ test: true });

			sinon.assert.calledOnceWithExactly(connectionTokens.set, user._id, connection, hashLoginToken('stamped'), onError);
			sinon.assert.calledOnceWithExactly(setUserId, user._id);
			sinon.assert.callOrder(validator, connectionTokens.set, setUserId, onLogin);
		});

		it('runs onLoginFailure, then throws the error of a failed attempt', async () => {
			const error = new ClientSafeError(403, 'Forbidden');
			handlerResult = { userId: user._id, error };

			const thrown = await logIn({ test: true }).catch((e: unknown) => e);

			expect(thrown).to.include({ error: 401, reason: 'User not found' });
			expect(onLoginFailure.calledOnce).to.be.true;
			expect(onLoginFailure.firstCall.args[0]).to.deep.include({ allowed: false, user, error: thrown });
			expect(onLogin.called).to.be.false;
			expect(addLoginToken.called).to.be.false;
			expect(setUserId.called).to.be.false;
		});

		it('fails as an attempt with the totp-required error a validator throws', async () => {
			const error = new ClientSafeError('totp-required', 'TOTP Required', { method: 'email' });
			validator.rejects(error);

			expect(await logIn({ test: true }).catch((e: unknown) => e)).to.equal(error);

			expect(onLoginFailure.firstCall.args[0]).to.deep.include({ allowed: false, error });
			expect(addLoginToken.called).to.be.false;
		});

		it('fails with error-invalid-login-attempt before inserting a login token when the connection is null', async () => {
			validator.callsFake((attempt: unknown) => {
				if (!isLoginAttempt(attempt)) {
					throw new ClientSafeError('error-invalid-login-attempt', 'Invalid Login Attempt');
				}
				return true;
			});
			invocation = { connection: null as unknown as IMethodConnection, userId: null, setUserId };

			expect(await logIn({ test: true }).catch((e: unknown) => e))
				.to.be.instanceOf(ClientSafeError)
				.and.include({ error: 'error-invalid-login-attempt' });

			expect(onLoginFailure.calledOnce).to.be.true;
			expect(addLoginToken.called).to.be.false;
		});
	});

	describe('attemptLogin', () => {
		it('throws without any hook when the result has neither a userId nor an error', async () => {
			const error = await accounts.attemptLogin(invocation, 'login', [{}], { type: 'test' }, context).catch((e: unknown) => e);

			expect(error).to.be.instanceOf(Error).and.include({ message: 'A login method must specify a userId or an error' });

			expect(validator.called).to.be.false;
			expect(onLoginFailure.called).to.be.false;
		});
	});

	describe('logoutMethod', () => {
		it('pulls the connection token, runs the logout hooks, then clears the user', async () => {
			connectionTokens.get.withArgs(connection.id).returns('hashed');
			invocation.userId = user._id;

			await accounts.logoutMethod(invocation, context);

			sinon.assert.calledOnceWithExactly(unsetOneLoginTokenHashedOrPlain, user._id, 'hashed');
			sinon.assert.calledOnceWithExactly(onLogout, { user, connection });
			sinon.assert.calledOnceWithExactly(setUserId, null);
			sinon.assert.callOrder(unsetOneLoginTokenHashedOrPlain, onLogout, setUserId);
			sinon.assert.calledOnceWithExactly(connectionTokens.set, user._id, connection, null, onError);
		});

		it('keeps the connection logged in with its token when the token cannot be removed from the user', async () => {
			const error = new Error('db down');
			unsetOneLoginTokenHashedOrPlain.rejects(error);
			connectionTokens.get.withArgs(connection.id).returns('hashed');
			invocation.userId = user._id;

			expect(await accounts.logoutMethod(invocation, context).catch((e: unknown) => e)).to.equal(error);

			expect(connectionTokens.set.lastCall.args).to.deep.equal([user._id, connection, 'hashed', onError]);
			expect(onLogout.called).to.be.false;
			expect(setUserId.called).to.be.false;
		});

		it('writes nothing when the connection has no token', async () => {
			invocation.userId = user._id;

			await accounts.logoutMethod(invocation, context);

			expect(unsetOneLoginTokenHashedOrPlain.called).to.be.false;
			sinon.assert.calledOnceWithExactly(setUserId, null);
		});
	});
});
