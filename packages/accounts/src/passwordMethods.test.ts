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
	findOneByEmailAddress: sinon.stub(),
	findOneByPasswordResetToken: sinon.stub(),
	findOneByPasswordEnrollToken: sinon.stub(),
	findOneByEmailVerificationToken: sinon.stub(),
	completePasswordReset: sinon.stub(),
	completePasswordEnroll: sinon.stub(),
	changePasswordKeepingToken: sinon.stub(),
	verifyEmailByToken: sinon.stub(),
	unsetLoginTokens: sinon.stub(),
	addLoginToken: sinon.stub(),
};

const validator = sinon.stub();
const onLogin = sinon.stub();
const onLoginFailure = sinon.stub();
const onError = sinon.stub();
const sendResetPasswordEmail = sinon.stub();
const connectionTokens = { get: sinon.stub(), set: sinon.stub() };
const onPasswordReset = sinon.stub();
const context = { onError, loginExpirationInDays: 30, connectionTokens, onPasswordReset };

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
			sinon.assert.callOrder(Users.completePasswordReset, Users.unsetLoginTokens, onPasswordReset, validator, Users.addLoginToken, onLogin);
			sinon.assert.calledOnceWithExactly(onPasswordReset, 'user-id');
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
			expect(onPasswordReset.called).to.be.false;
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

	describe('verifyEmail', () => {
		const makeUser = (record: { token?: string; address?: string; when?: unknown } = {}) => ({
			_id: 'user-id',
			emails: [
				{ address: 'other@example.com', verified: true },
				{ address: EMAIL, verified: false },
			],
			services: { email: { verificationTokens: [{ token: 'token', address: EMAIL, when: ago(0), ...record }] } },
		});
		const verify = (...args: unknown[]) => accounts.verifyEmailMethod(invocation, args, context);

		it('verifies the address the token was sent to and logs in', async () => {
			Users.findOneByEmailVerificationToken.withArgs('token').resolves(makeUser());
			Users.verifyEmailByToken.resolves(matched(1));

			expect(await verify('token')).to.include({ id: 'user-id', type: 'password' });

			sinon.assert.calledOnceWithExactly(Users.verifyEmailByToken, 'user-id', { token: 'token', address: EMAIL }, 1);
		});

		it('fails without a user for an unknown token', async () => {
			Users.findOneByEmailVerificationToken.resolves(null);

			await expectFailedAttempt(verify('token'), 'verifyEmail', 'Verify email link expired');
		});

		it('fails as the user when the token record is missing, undated or older than 3 days', async () => {
			for (const record of [{ token: 'other' }, { when: undefined }, { when: ago(3 * DAY + 1000) }]) {
				onLoginFailure.resetHistory();
				Users.findOneByEmailVerificationToken.resolves(makeUser(record));
				await expectFailedAttempt(verify('token'), 'verifyEmail', 'Verify email link expired', 'user-id');
			}
			expect(Users.verifyEmailByToken.called).to.be.false;
		});

		it('fails as the user when the address is no longer theirs', async () => {
			Users.findOneByEmailVerificationToken.resolves(makeUser({ address: 'old@example.com' }));

			await expectFailedAttempt(verify('token'), 'verifyEmail', 'Verify email link is for unknown address', 'user-id');
		});

		it('fails when another request used the token first', async () => {
			Users.findOneByEmailVerificationToken.resolves(makeUser());
			Users.verifyEmailByToken.resolves(matched(0));

			await expectFailedAttempt(verify('token'), 'verifyEmail', 'Verify email link expired', 'user-id');
		});

		it('turns a malformed token into a failed attempt', async () => {
			await expectMalformedAttempt(verify({ $ne: null }), 'verifyEmail');
			expect(Users.findOneByEmailVerificationToken.called).to.be.false;
		});
	});

	describe('createUser', () => {
		it('always fails as a login attempt', async () => {
			await expectFailedAttempt(accounts.createUserMethod(invocation, [{ username: 'jane' }], context), 'createUser', 'Signups forbidden');
		});

		it('turns malformed options into a failed attempt', async () => {
			await expectMalformedAttempt(accounts.createUserMethod(invocation, ['jane'], context), 'createUser');
		});
	});

	describe('changePassword', () => {
		let bcryptHash: string;

		const change = (oldPassword: unknown, newPassword: unknown) =>
			accounts.changePasswordMethod(invocation, oldPassword, newPassword, context);

		before(async () => {
			bcryptHash = await bcrypt.hash(SHA256('old password'), 4);
		});

		beforeEach(() => {
			invocation.userId = 'user-id';
			Users.findOneById.resolves({ _id: 'user-id', services: { password: { bcrypt: bcryptHash } } });
		});

		it("stores the new password, keeping only the connection's token", async () => {
			connectionTokens.get.withArgs('connection-id').returns('current-hashed');

			expect(await change('old password', 'new password')).to.deep.equal({ passwordChanged: true });

			sinon.assert.calledOnceWithExactly(Users.changePasswordKeepingToken, 'user-id', sinon.match.string, 'current-hashed');
			expect(await bcrypt.compare(SHA256('new password'), Users.changePasswordKeepingToken.firstCall.args[1])).to.be.true;
			expect(validator.called).to.be.false;
		});

		it('keeps no token when the connection has none', async () => {
			await change('old password', 'new password');

			sinon.assert.calledOnceWithExactly(Users.changePasswordKeepingToken, 'user-id', sinon.match.string, undefined);
		});

		it('fails when nobody is logged in', async () => {
			invocation.userId = null;

			expect(await rejection(change('old password', 'new password'))).to.include({ error: 401, reason: 'Must be logged in' });
		});

		it('fails the same way for a wrong password, a user without one and a missing user', async () => {
			const errors = [await rejection(change('wrong password', 'new password'))];
			Users.findOneById.resolves({ _id: 'user-id', services: {} });
			errors.push(await rejection(change('old password', 'new password')));
			Users.findOneById.resolves(null);
			errors.push(await rejection(change('old password', 'new password')));

			for (const error of errors) {
				expect(error).to.include({ error: 403, reason: 'Something went wrong. Please check your credentials.' });
			}
			expect(Users.changePasswordKeepingToken.called).to.be.false;
		});

		it('refuses malformed passwords before reading the user', async () => {
			expect(await rejection(change({ $ne: null }, 'new password'))).to.be.instanceOf(LoginValidationError);
			expect(await rejection(change('old password', undefined))).to.be.instanceOf(LoginValidationError);
			expect(Users.findOneById.called).to.be.false;
		});
	});

	describe('forgotPassword', () => {
		const forgot = (options: unknown) => accounts.forgotPasswordMethod(options, sendResetPasswordEmail);

		it('mails the address that matched a padded email in another case', async () => {
			Users.findOneByEmailAddress
				.withArgs('JOHN@example.com')
				.resolves({ _id: 'user-id', emails: [{ address: 'other@example.com' }, { address: EMAIL }] });

			expect(await forgot({ email: '  JOHN@example.com ' })).to.be.undefined;

			sinon.assert.calledOnceWithExactly(sendResetPasswordEmail, 'user-id', EMAIL);
		});

		it('mails the address the lookup matched by its full-width letters', async () => {
			Users.findOneByEmailAddress.resolves({ _id: 'user-id', emails: [{ address: 'other@example.com' }, { address: EMAIL }] });

			await forgot({ email: 'ｊｏｈｎ@example.com' });

			sinon.assert.calledOnceWithExactly(sendResetPasswordEmail, 'user-id', EMAIL);
		});

		it('answers nothing for an unknown or blank email', async () => {
			Users.findOneByEmailAddress.resolves(null);

			expect(await forgot({ email: EMAIL })).to.be.undefined;
			expect(await forgot({ email: ' ' })).to.be.undefined;

			expect(sendResetPasswordEmail.called).to.be.false;
			sinon.assert.calledOnce(Users.findOneByEmailAddress);
		});

		it('refuses malformed options', async () => {
			for (const options of [undefined, { email: { $ne: null } }, { email: EMAIL, extra: true }]) {
				expect(await rejection(forgot(options))).to.be.instanceOf(LoginValidationError);
			}
			expect(Users.findOneByEmailAddress.called).to.be.false;
		});
	});
});
