import { createRequire } from 'node:module';
import { before, beforeEach, describe, it } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMethodConnection } from '@rocket.chat/core-typings';
import { SHA256 } from '@rocket.chat/sha256';
import bcrypt from 'bcrypt';
import { expect } from 'chai';
import sinon from 'sinon';

import type { ILoginAttempt } from './ILoginAttempt.js';
import { LoginValidationError } from './schemas.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const DAY = 24 * 60 * 60 * 1000;
const EMAIL = 'john@example.com';

const Users = {
	findOneById: sinon.stub(),
	findOneByPasswordResetToken: sinon.stub(),
	findOneByPasswordEnrollToken: sinon.stub(),
	completePasswordReset: sinon.stub(),
	completePasswordEnroll: sinon.stub(),
	unsetLoginTokens: sinon.stub(),
	addLoginToken: sinon.stub(),
};

const validator = sinon.stub();
const onLogin = sinon.stub();
const onLoginFailure = sinon.stub();
const onError = sinon.stub();
const connectionTokens = { get: sinon.stub(), set: sinon.stub() };
const context = { onError, loginExpirationInDays: 30, connectionTokens };

const ago = (ms: number) => new Date(Date.now() - ms);
const matched = (matchedCount: number) => ({ matchedCount });
const rejection = (result: Promise<unknown>) =>
	result.then(
		() => expect.fail('expected a rejection'),
		(error: unknown) => error,
	);

describe('password methods', () => {
	let accounts: typeof import('./index.js');
	let connection: IMethodConnection;
	let invocation: { connection: IMethodConnection; userId: string | null };

	const expectFailedAttempt = async (result: Promise<unknown>, methodName: string, reason: string, userId?: string) => {
		const error = await rejection(result);

		expect(error).to.be.instanceOf(ClientSafeError).and.include({ error: 403, reason });
		expect(onLoginFailure.calledOnce).to.be.true;
		const [attempt] = onLoginFailure.firstCall.args as [ILoginAttempt];
		expect(attempt).to.deep.include({ type: 'password', allowed: false, methodName, error });
		expect(attempt.user?._id).to.equal(userId);
		expect(Users.addLoginToken.called).to.be.false;
	};

	const expectMalformedAttempt = async (result: Promise<unknown>, methodName: string) => {
		const error = await rejection(result);

		expect(error).to.be.instanceOf(LoginValidationError);
		expect(validator.calledOnce).to.be.true;
		expect(onLoginFailure.firstCall.args[0]).to.deep.include({ type: 'password', allowed: false, methodName });
	};

	before(async () => {
		mockModel('Users', Users);
		accounts = await import('./index.js');
		accounts.loginHooks.validateLoginAttempt(validator);
		accounts.loginHooks.onLogin(onLogin);
		accounts.loginHooks.onLoginFailure(onLoginFailure);
	});

	beforeEach(() => {
		sinon.resetHistory();
		sinon.resetBehavior();
		validator.returns(true);
		Users.findOneById.callsFake(async (_id: string) => ({ _id }));
		connection = { id: 'connection-id', close: sinon.stub(), clientAddress: '', httpHeaders: {} };
		invocation = { connection, userId: null };
	});

	describe('resetPassword', () => {
		const makeUser = (kind: 'reset' | 'enroll', when: Date, email = EMAIL) => ({
			_id: 'user-id',
			emails: [{ address: EMAIL, verified: false }],
			services: { password: { [kind]: { token: 'token', email, when, reason: kind } } },
		});
		const reset = (...args: unknown[]) => accounts.resetPasswordMethod(invocation, args, context);

		it('stores the new password, clears the login tokens and logs in', async () => {
			Users.findOneByPasswordResetToken.withArgs('token').resolves(makeUser('reset', ago(2 * DAY)));
			Users.completePasswordReset.resolves(matched(1));

			expect(await reset('token', 'new password')).to.include({ id: 'user-id', type: 'password' });

			sinon.assert.calledOnceWithExactly(Users.completePasswordReset, 'user-id', { token: 'token', email: EMAIL }, sinon.match.string);
			expect(await bcrypt.compare(SHA256('new password'), Users.completePasswordReset.firstCall.args[2])).to.be.true;
			sinon.assert.callOrder(Users.completePasswordReset, Users.unsetLoginTokens, validator, Users.addLoginToken, onLogin);
			sinon.assert.calledOnceWithExactly(Users.unsetLoginTokens, 'user-id');
			expect(onLogin.firstCall.args[0]).to.deep.include({ methodName: 'resetPassword', methodArguments: ['token', 'new password'] });
		});

		it('accepts an enroll token for 30 days', async () => {
			Users.findOneByPasswordResetToken.resolves(null);
			Users.findOneByPasswordEnrollToken.withArgs('token').resolves(makeUser('enroll', ago(29 * DAY)));
			Users.completePasswordEnroll.resolves(matched(1));

			expect(await reset('token', 'new password')).to.include({ id: 'user-id' });

			sinon.assert.calledOnceWithExactly(Users.completePasswordEnroll, 'user-id', { token: 'token', email: EMAIL }, sinon.match.string);
			expect(Users.completePasswordReset.called).to.be.false;
		});

		it('fails with an unknown token', async () => {
			Users.findOneByPasswordResetToken.resolves(null);
			Users.findOneByPasswordEnrollToken.resolves(null);

			await expectFailedAttempt(reset('token', 'new password'), 'resetPassword', 'Token expired');
		});

		it('fails with a reset token older than 3 days or an enroll token older than 30', async () => {
			Users.findOneByPasswordResetToken.resolves(makeUser('reset', ago(3 * DAY + 1000)));
			await expectFailedAttempt(reset('token', 'new password'), 'resetPassword', 'Token expired');

			onLoginFailure.resetHistory();
			Users.findOneByPasswordResetToken.resolves(null);
			Users.findOneByPasswordEnrollToken.resolves(makeUser('enroll', ago(30 * DAY + 1000)));
			await expectFailedAttempt(reset('token', 'new password'), 'resetPassword', 'Token expired');
		});

		it("fails as the user when the token's address is no longer theirs", async () => {
			Users.findOneByPasswordResetToken.resolves(makeUser('reset', ago(0), 'old@example.com'));

			await expectFailedAttempt(reset('token', 'new password'), 'resetPassword', 'Token has invalid email address', 'user-id');
			expect(connectionTokens.set.called).to.be.false;
		});

		it('leaves the connection without a token when the update matches no user', async () => {
			connectionTokens.get.returns('old-hashed');
			Users.findOneByPasswordResetToken.resolves(makeUser('reset', ago(0)));
			Users.completePasswordReset.resolves(matched(0));

			await expectFailedAttempt(reset('token', 'new password'), 'resetPassword', 'Invalid email', 'user-id');

			sinon.assert.calledOnceWithExactly(connectionTokens.set, 'user-id', connection, null, onError);
			expect(Users.unsetLoginTokens.called).to.be.false;
		});

		it("gives the connection its own user's token back when a write throws", async () => {
			const error = new Error('db down');
			for (const failing of [Users.completePasswordReset, Users.unsetLoginTokens]) {
				connectionTokens.set.resetHistory();
				invocation.userId = 'connected-user';
				connectionTokens.get.withArgs('connection-id').returns('old-hashed');
				Users.findOneByPasswordResetToken.resolves(makeUser('reset', ago(0)));
				Users.completePasswordReset.resolves(matched(1));
				failing.rejects(error);

				expect(await rejection(reset('token', 'new password'))).to.equal(error);

				expect(connectionTokens.set.args).to.deep.equal([
					['user-id', connection, null, onError],
					['connected-user', connection, 'old-hashed', onError],
				]);
			}
		});

		it('turns malformed arguments into a failed attempt', async () => {
			for (const args of [
				[{ $ne: null }, 'new password'],
				['token'],
				['token', { digest: 'short', algorithm: 'sha-256' }],
				['token', 'a'.repeat(257)],
			]) {
				validator.resetHistory();
				onLoginFailure.resetHistory();
				await expectMalformedAttempt(reset(...args), 'resetPassword');
			}
			expect(Users.findOneByPasswordResetToken.called).to.be.false;
		});
	});
});
