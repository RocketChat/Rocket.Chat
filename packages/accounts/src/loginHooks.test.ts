import { createRequire } from 'node:module';
import { before, beforeEach, describe, it } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import type { Attempt } from './loginHooks.js';

// The models package has no exports map, so only CommonJS resolution finds its testing entry.
const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const onError = sinon.stub();
const findOneById = sinon.stub();

const connection = { id: 'connection-id' } as IMethodConnection;
const user = { _id: 'user-id', username: 'john' } as IUser;
const makeAttempt = (): Attempt => ({
	type: 'password',
	allowed: true,
	methodName: 'login',
	methodArguments: [{ user: { username: 'john' }, password: 'secret' }],
	user,
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('login hooks', () => {
	let hooks: typeof import('./loginHooks.js');
	let loadCount = 0;

	before(() => {
		mockModel('Users', { findOneById });
	});

	beforeEach(async () => {
		onError.reset();
		findOneById.reset();
		hooks = await import(`./loginHooks.js?test=${++loadCount}`);
	});

	it('runs every validator even after one throws, keeping the last error', async () => {
		const first = new ClientSafeError('first');
		const last = new ClientSafeError('last');
		const validators = [sinon.stub().throws(first), sinon.stub().returns(true), sinon.stub().rejects(last), sinon.stub().resolves(true)];
		validators.forEach((validator) => hooks.loginHooks.validateLoginAttempt(validator));
		const attempt = makeAttempt();

		await hooks.validateLogin(connection, attempt);

		validators.forEach((validator) => expect(validator.calledOnce).to.be.true);
		sinon.assert.callOrder(...validators);
		expect(attempt.allowed).to.be.false;
		expect(attempt.error).to.equal(last);
	});

	it('sets Login forbidden only when no error was set', async () => {
		hooks.loginHooks.validateLoginAttempt(() => false);
		const withoutError = makeAttempt();
		const earlier = new ClientSafeError('error-earlier');
		const withError = { ...makeAttempt(), allowed: false as const, error: earlier };

		await hooks.validateLogin(connection, withoutError);
		await hooks.validateLogin(connection, withError);

		expect(withoutError.allowed).to.be.false;
		expect(withoutError.error).to.be.instanceOf(ClientSafeError);
		expect(withoutError.error).to.include({ error: 403, reason: 'Login forbidden' });
		expect(withError.error).to.equal(earlier);
	});

	it('gives each callback its own clone and the same connection', async () => {
		const received: unknown[] = [];
		const record = (attempt: Record<string, unknown>) => {
			received.push(attempt);
			attempt.type = 'changed';
			return true;
		};
		hooks.loginHooks.validateLoginAttempt(record);
		hooks.loginHooks.onLogin(record);
		hooks.loginHooks.onLogin(record);
		const attempt = makeAttempt();

		await hooks.validateLogin(connection, attempt);
		await hooks.runOnLogin(connection, attempt, onError);

		expect(attempt.type).to.equal('password');
		expect(new Set(received).size).to.equal(3);
		received.forEach((clone) => {
			expect(clone).to.not.equal(attempt);
			expect(clone).to.have.property('connection', connection);
			expect(clone).to.have.property('user').that.deep.equals(user);
			expect(clone).to.not.have.property('user', user);
		});
	});

	it('copies the login arguments as they were sent, whatever their keys', async () => {
		const validator = sinon.stub().returns(true);
		hooks.loginHooks.validateLoginAttempt(validator);
		const options = { resume: 'token', extra: { callee: 'john', length: 3 }, at: new Date(0) };
		const attempt = { ...makeAttempt(), methodArguments: [options] } as Attempt;

		await hooks.validateLogin(connection, attempt);

		const [copy] = validator.firstCall.args[0].methodArguments;
		expect(copy).to.deep.equal(options);
		expect(copy.extra).to.not.equal(options.extra);
	});

	it('reports a throw as "Exception in onLogin callback" and continues', async () => {
		const err = new Error('boom');
		const next = sinon.stub();
		hooks.loginHooks.onLogin(() => {
			throw err;
		});
		hooks.loginHooks.onLogin(next);

		await hooks.runOnLogin(connection, makeAttempt(), onError);

		expect(onError.calledOnceWithExactly('Exception in onLogin callback', err)).to.be.true;
		expect(next.calledOnce).to.be.true;
	});

	it('reports a rejection the same way and continues', async () => {
		const err = new Error('boom');
		const next = sinon.stub();
		hooks.loginHooks.onLoginFailure(sinon.stub().rejects(err));
		hooks.loginHooks.onLoginFailure(next);

		await hooks.runOnLoginFailure(connection, { ...makeAttempt(), allowed: false }, onError);

		expect(onError.calledOnceWithExactly('Exception in onLoginFailure callback', err)).to.be.true;
		expect(next.calledOnce).to.be.true;
	});

	(
		[
			{ register: 'onLogin', run: 'runOnLogin', allowed: true },
			{ register: 'onLoginFailure', run: 'runOnLoginFailure', allowed: false },
		] as const
	).forEach(({ register, run, allowed }) => {
		it(`awaits ${register} callbacks in order`, async () => {
			const calls: string[] = [];
			hooks.loginHooks[register](async () => {
				await flush();
				calls.push('first');
			});
			hooks.loginHooks[register](() => {
				calls.push('second');
			});

			await hooks[run](connection, { ...makeAttempt(), allowed } as Attempt, onError);

			expect(calls).to.deep.equal(['first', 'second']);
		});
	});

	it('runOnLogout resolves after the user fetch, before its callbacks settle, and reports their rejections', async () => {
		const fetched = Promise.withResolvers<IUser>();
		const callback = Promise.withResolvers<void>();
		findOneById.returns(fetched.promise);
		const onLogout = sinon.stub().returns(callback.promise);
		hooks.loginHooks.onLogout(onLogout);
		let resolved = false;

		const logout = hooks.runOnLogout({ connection, userId: 'user-id' }, onError).then(() => {
			resolved = true;
		});
		await flush();
		expect(resolved).to.be.false;

		fetched.resolve(user);
		await logout;
		expect(onLogout.calledOnceWithExactly({ user, connection })).to.be.true;
		expect(onError.called).to.be.false;

		const err = new Error('boom');
		callback.reject(err);
		await flush();
		expect(onError.calledOnceWithExactly('Exception in onLogout callback', err)).to.be.true;
	});

	it('fetches the user once, only when a callback exists', async () => {
		findOneById.resolves(user);

		await hooks.runOnLogout({ connection, userId: 'user-id' }, onError);
		expect(findOneById.called).to.be.false;

		const first = sinon.stub();
		const second = sinon.stub();
		hooks.loginHooks.onLogout(first);
		hooks.loginHooks.onLogout(second);

		await hooks.runOnLogout({ connection, userId: 'user-id' }, onError);
		expect(findOneById.calledOnceWithExactly('user-id')).to.be.true;
		expect(first.calledOnceWithExactly({ user, connection })).to.be.true;
		expect(second.calledOnceWithExactly({ user, connection })).to.be.true;

		findOneById.resetHistory();
		await hooks.runOnLogout({ connection, userId: null }, onError);
		expect(findOneById.called).to.be.false;
		expect(first.secondCall.args[0]).to.deep.equal({ user: undefined, connection });
	});

	it('passes user undefined when the fetched user does not exist', async () => {
		findOneById.resolves(null);
		const onLogout = sinon.stub();
		hooks.loginHooks.onLogout(onLogout);

		await hooks.runOnLogout({ connection, userId: 'user-id' }, onError);

		expect(findOneById.calledOnceWithExactly('user-id')).to.be.true;
		expect(onLogout.calledOnceWithExactly({ user: undefined, connection })).to.be.true;
	});
});
