import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import type { SettingValue } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import bcrypt from 'bcrypt';
import { expect } from 'chai';
import sinon from 'sinon';

import type { TwoFactorUser } from './ICodeCheck';
import { createFakeUser } from '../../../../tests/mocks/data';
import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';
import { i18n } from '../../i18n';

let clock: sinon.SinonFakeTimers;
let EmailCheck: typeof import('./EmailCheck').EmailCheck;
const settings = { get: sinon.stub<[key: string], SettingValue>() };
const Mailer = {
	send: sinon.stub<
		Parameters<typeof import('../../notifications/email/api').send>,
		ReturnType<typeof import('../../notifications/email/api').send>
	>(),
};

const users = {
	addEmailCodeByUserId: sinon.stub<[userId: string, hash: string, expire: Date, notSentSince: Date], Promise<{ modifiedCount: number }>>(),
	removeEmailCodeOfUserId: sinon.stub(),
	removeExpiredEmailCodeOfUserId: sinon.stub(),
	incrementInvalidEmailCodeAttempt: sinon.stub(),
	maxInvalidEmailCodeAttemptsReached: sinon.stub<[userId: string, maxAttempts: number], Promise<boolean>>(),
};

const NOW = new Date('2026-10-15T12:00:00.000Z');
const FIVE_MINUTES = 5 * 60 * 1000;

let workspaceSettings: Record<string, SettingValue>;

const makeUser = (overrides: Partial<TwoFactorUser> = {}): TwoFactorUser =>
	createFakeUser({
		username: 'alice',
		emails: [{ address: 'alice@example.com', verified: true }],
		services: { email2fa: { enabled: true, changedAt: NOW } },
		...overrides,
	});

const withStoredCode = async (code: string, expire: Date, attempts = 0): Promise<TwoFactorUser> =>
	makeUser({
		services: {
			email2fa: { enabled: true, changedAt: NOW },
			emailCode: { code: await bcrypt.hash(code, 4), expire, attempts },
		},
	});

const sentEmails = () => Mailer.send.args.map(([email]) => email);

describe('EmailCheck', () => {
	before(() => {
		mock.module('../../../settings', { exports: { settings } });
		mock.module('../../notifications/email/api', { exports: Mailer });
		mockModel('Users', users);
		({ EmailCheck } = requireFresh<typeof import('./EmailCheck')>(require, './EmailCheck'));
	});
	after(() => mock.restoreAll());

	let emailCheck: InstanceType<typeof EmailCheck>;

	beforeEach(() => {
		settings.get.reset();
		Mailer.send.reset();
		users.addEmailCodeByUserId.reset();
		users.removeEmailCodeOfUserId.reset();
		users.removeExpiredEmailCodeOfUserId.reset();
		users.incrementInvalidEmailCodeAttempt.reset();
		users.maxInvalidEmailCodeAttemptsReached.reset();
		clock = sinon.useFakeTimers({ now: NOW, toFake: ['Date'] });

		workspaceSettings = {
			Accounts_TwoFactorAuthentication_By_Email_Enabled: true,
			Accounts_TwoFactorAuthentication_By_Email_Code_Expiration: '3600',
			Accounts_TwoFactorAuthentication_Max_Invalid_Email_Code_Attempts: 5,
			From_Email: 'no-reply@example.com',
		};
		settings.get.callsFake((key: string) => workspaceSettings[key]);
		users.addEmailCodeByUserId.resolves({ modifiedCount: 1 });

		emailCheck = new EmailCheck();
	});

	afterEach(() => clock.restore());

	describe('isEnabled', () => {
		it('is enabled for a user with email 2FA on and a verified email', () => {
			expect(emailCheck.isEnabled(makeUser())).to.equal(true);
		});

		it('is not enabled for a user who has not turned email 2FA on', () => {
			expect(emailCheck.isEnabled(makeUser({ services: { email2fa: { enabled: false, changedAt: NOW } } }))).to.equal(false);
		});

		it('is not enabled for a user without email addresses', () => {
			expect(emailCheck.isEnabled(makeUser({ emails: undefined }))).to.equal(false);
		});

		it('is not enabled for a user whose only email is unverified', () => {
			expect(emailCheck.isEnabled(makeUser({ emails: [{ address: 'alice@example.com', verified: false }] }))).to.equal(false);
		});

		it('is not enabled for an OAuth user when email 2FA is not available for OAuth users', () => {
			expect(emailCheck.isEnabled(makeUser({ services: { google: {}, email2fa: { enabled: true, changedAt: NOW } } }))).to.equal(false);
		});
	});

	describe('verify', () => {
		it('rejects a matching code when email 2FA is disabled in the workspace', async () => {
			workspaceSettings.Accounts_TwoFactorAuthentication_By_Email_Enabled = false;
			const user = await withStoredCode('123456', new Date(NOW.getTime() + FIVE_MINUTES));

			await expect(emailCheck.verify(user, '123456')).to.eventually.equal(false);
			expect(users.removeEmailCodeOfUserId.called).to.be.false;
		});

		it('rejects any code when the user has no stored code', async () => {
			await expect(emailCheck.verify(makeUser(), '123456')).to.eventually.equal(false);
			expect(users.incrementInvalidEmailCodeAttempt.called).to.be.false;
		});

		it('rejects a matching code once it has expired', async () => {
			const user = await withStoredCode('123456', new Date(NOW.getTime() - 1));

			await expect(emailCheck.verify(user, '123456')).to.eventually.equal(false);
			expect(users.removeEmailCodeOfUserId.called).to.be.false;
			expect(users.incrementInvalidEmailCodeAttempt.called).to.be.false;
		});

		it('accepts the code typed with separators and consumes it', async () => {
			const user = await withStoredCode('123456', new Date(NOW.getTime() + FIVE_MINUTES));

			await expect(emailCheck.verify(user, ' 123-456 ')).to.eventually.equal(true);
			sinon.assert.calledWithExactly(users.removeEmailCodeOfUserId, user._id);
			expect(users.incrementInvalidEmailCodeAttempt.called).to.be.false;
		});

		it('rejects a matching code once the failed-attempt limit is reached', async () => {
			const user = await withStoredCode('123456', new Date(NOW.getTime() + FIVE_MINUTES), 5);

			await expect(emailCheck.verify(user, '123456')).to.eventually.equal(false);
			expect(users.removeEmailCodeOfUserId.called).to.be.false;
		});

		it('rejects a wrong code and counts the failed attempt', async () => {
			const user = await withStoredCode('123456', new Date(NOW.getTime() + FIVE_MINUTES));

			await expect(emailCheck.verify(user, '654321')).to.eventually.equal(false);
			sinon.assert.calledWithExactly(users.incrementInvalidEmailCodeAttempt, user._id);
			expect(users.removeEmailCodeOfUserId.called).to.be.false;
		});
	});

	describe('sendEmailCode', () => {
		it('stores a hash of the emailed six-digit code, expiring after the configured seconds', async () => {
			const user = makeUser();

			await emailCheck.sendEmailCode(user);

			const [[userId, hash, expire]] = users.addEmailCodeByUserId.args;
			const [{ data, text, html }] = sentEmails();
			expect(userId).to.equal(user._id);
			expect(expire).to.deep.equal(new Date(NOW.getTime() + 3600 * 1000));
			const code = String(data?.code);
			expect(code).to.match(/^\d{3}-\d{3}$/);
			await expect(bcrypt.compare(code.replace('-', ''), hash)).to.eventually.equal(true);
			expect(text).to.include('__code__');
			expect(html).to.include('__code__');
		});

		it('sends the same code to every verified address and skips unverified ones', async () => {
			const user = makeUser({
				emails: [
					{ address: 'first@example.com', verified: true },
					{ address: 'unverified@example.com', verified: false },
					{ address: 'second@example.com', verified: true },
				],
			});

			await emailCheck.sendEmailCode(user);

			const emails = sentEmails();
			expect(emails.map(({ to }) => to)).to.deep.equal(['first@example.com', 'second@example.com']);
			expect(emails[1].data?.code).to.equal(emails[0].data?.code);
			expect(emails[0].from).to.equal('no-reply@example.com');
		});

		(
			[
				{ case: "the user's language", userLanguage: 'pt-BR', workspaceLanguage: 'de', expected: 'pt-BR' },
				{ case: 'the workspace language when the user has none', userLanguage: undefined, workspaceLanguage: 'de', expected: 'de' },
				{ case: 'English when neither is set', userLanguage: undefined, workspaceLanguage: '', expected: 'en' },
			] as const
		).forEach(({ case: name, userLanguage, workspaceLanguage, expected }) => {
			it(`writes the email in ${name}`, async () => {
				workspaceSettings.Language = workspaceLanguage;

				await emailCheck.sendEmailCode(makeUser({ language: userLanguage }));

				const [{ text, html }] = sentEmails();
				expect(text).to.include(i18n.t('Here_is_your_authentication_code', { lng: expected }));
				expect(html).to.include(i18n.t('Do_not_provide_this_code_to_anyone', { lng: expected }));
			});
		});

		it('does not email a code when one was sent in the last minute', async () => {
			users.addEmailCodeByUserId.resolves({ modifiedCount: 0 });

			await expect(emailCheck.sendEmailCode(makeUser())).to.eventually.equal(false);
			expect(users.addEmailCodeByUserId.getCall(0).args[3]).to.deep.equal(new Date(NOW.getTime() - 60_000));
			expect(Mailer.send.called).to.be.false;
		});

		it('fails when the email cannot be delivered', async () => {
			const error = new Error('SMTP unavailable');
			Mailer.send.onFirstCall().rejects(error);

			await expect(emailCheck.sendEmailCode(makeUser())).to.be.rejectedWith(error);
		});
	});

	describe('processInvalidCode', () => {
		let attempts: number | undefined;

		beforeEach(() => {
			users.maxInvalidEmailCodeAttemptsReached.callsFake(async (_userId, maxAttempts) => (attempts ?? 0) >= maxAttempts);
		});

		it('reuses a pending code without sending another email', async () => {
			attempts = 4;
			const expire = new Date(NOW.getTime() + FIVE_MINUTES);
			const user = await withStoredCode('123456', expire, attempts);

			await expect(emailCheck.processInvalidCode(user)).to.eventually.deep.equal({
				emailOrUsername: 'alice',
				codeGenerated: false,
				codeExpires: expire,
			});
			expect(Mailer.send.called).to.be.false;
			expect(users.addEmailCodeByUserId.called).to.be.false;
		});

		it('purges expired codes and emails a new one when the user has none', async () => {
			attempts = undefined;
			const user = makeUser();

			await expect(emailCheck.processInvalidCode(user)).to.eventually.deep.equal({ emailOrUsername: 'alice', codeGenerated: true });
			sinon.assert.calledWithExactly(users.removeExpiredEmailCodeOfUserId, user._id);
			expect(users.addEmailCodeByUserId.callCount).to.equal(1);
			expect(sentEmails().map(({ to }) => to)).to.deep.equal(['alice@example.com']);
		});

		it('emails a new code once the configured failed-attempt limit is reached', async () => {
			attempts = 5;
			const user = await withStoredCode('123456', new Date(NOW.getTime() + FIVE_MINUTES), attempts);

			await expect(emailCheck.processInvalidCode(user)).to.eventually.deep.equal({ emailOrUsername: 'alice', codeGenerated: true });
			expect(Mailer.send.callCount).to.equal(1);
		});

		it('reports that no code was generated when one was sent in the last minute', async () => {
			attempts = 5;
			users.addEmailCodeByUserId.resolves({ modifiedCount: 0 });
			const user = await withStoredCode('123456', new Date(NOW.getTime() + FIVE_MINUTES), attempts);

			await expect(emailCheck.processInvalidCode(user)).to.eventually.deep.equal({ emailOrUsername: 'alice', codeGenerated: false });
			expect(Mailer.send.called).to.be.false;
		});

		// This is wrong: the cutoff sits five minutes in the past, so a code that already expired is reused,
		// and verify() then rejects it without a new email being sent.
		it('reuses a code that expired less than five minutes ago', async () => {
			attempts = 0;
			const expire = new Date(NOW.getTime() - FIVE_MINUTES + 1);
			const user = await withStoredCode('123456', expire, attempts);

			await expect(emailCheck.processInvalidCode(user)).to.eventually.deep.include({ codeGenerated: false, codeExpires: expire });
			expect(Mailer.send.called).to.be.false;
		});

		it('emails a new code when the stored one expired five minutes ago', async () => {
			attempts = 0;
			const user = await withStoredCode('123456', new Date(NOW.getTime() - FIVE_MINUTES), attempts);

			await expect(emailCheck.processInvalidCode(user)).to.eventually.deep.include({ codeGenerated: true });
			expect(Mailer.send.callCount).to.equal(1);
		});

		it('identifies a user without a username by the first verified email', async () => {
			attempts = undefined;
			const user = makeUser({
				username: undefined,
				emails: [
					{ address: 'unverified@example.com', verified: false },
					{ address: 'verified@example.com', verified: true },
				],
			});

			await expect(emailCheck.processInvalidCode(user)).to.eventually.deep.equal({
				emailOrUsername: 'verified@example.com',
				codeGenerated: true,
			});
		});
	});
});
