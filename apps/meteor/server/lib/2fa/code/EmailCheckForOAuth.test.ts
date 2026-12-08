import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services/dist/ClientSafeError';
import type { SettingValue } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import bcrypt from 'bcrypt';
import { expect } from 'chai';
import sinon from 'sinon';

import type { TwoFactorUser } from './ICodeCheck';
import { createFakeUser } from '../../../../tests/mocks/data';
import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

let clock: sinon.SinonFakeTimers;
let EmailCheckForOAuth: typeof import('./EmailCheckForOAuth').EmailCheckForOAuth;
const settings = { get: sinon.stub<[string], SettingValue>() };
const Mailer = { send: sinon.stub() };

const NOW = new Date('2026-10-15T12:00:00.000Z');
const FIVE_MINUTES = 5 * 60 * 1000;

const workspaceSettings: Record<string, SettingValue> = {
	Accounts_TwoFactorAuthentication_By_Email_Enabled: true,
	Accounts_TwoFactorAuthentication_By_Email_Code_Expiration: '3600',
	Accounts_TwoFactorAuthentication_Max_Invalid_Email_Code_Attempts: 5,
	From_Email: 'no-reply@example.com',
};

const users = {
	addEmailCodeByUserId: sinon.stub<[string, string, Date, Date], Promise<{ modifiedCount: number }>>(),
	removeEmailCodeOfUserId: sinon.stub(),
	removeExpiredEmailCodeOfUserId: sinon.stub(),
	incrementInvalidEmailCodeAttempt: sinon.stub(),
	maxInvalidEmailCodeAttemptsReached: sinon.stub<[string, number], Promise<boolean>>(),
};

const challenges = {
	createTwoFactorChallenge: sinon.stub(),
	findOneByPendingChallengeId: sinon.stub(),
	removeByPendingChallengeId: sinon.stub(),
};

const makeUser = async (code?: string): Promise<TwoFactorUser> =>
	createFakeUser({
		username: 'alice',
		emails: [{ address: 'alice@example.com', verified: true }],
		services: {
			email2fa: { enabled: true, changedAt: NOW },
			...(code && { emailCode: { code: await bcrypt.hash(code, 4), expire: new Date(NOW.getTime() + FIVE_MINUTES), attempts: 0 } }),
		},
	});

describe('EmailCheckForOAuth', () => {
	before(() => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				ClientSafeError,
			},
		});
		mock.module('../../../settings', { exports: { settings } });
		mock.module('../../notifications/email/api', { exports: Mailer });
		mockModel('Users', users);
		mockModel('TwoFactorChallenges', challenges);
		({ EmailCheckForOAuth } = requireFresh<typeof import('./EmailCheckForOAuth')>(require, './EmailCheckForOAuth', './EmailCheck'));
	});
	after(() => mock.restoreAll());

	beforeEach(() => {
		[settings.get, Mailer.send, ...Object.values(users), ...Object.values(challenges)].forEach((stub) => stub.resetHistory());
		clock = sinon.useFakeTimers({ now: NOW, toFake: ['Date'] });
		settings.get.callsFake((key: string) => workspaceSettings[key]);
		users.addEmailCodeByUserId.resolves({ modifiedCount: 1 });
	});

	afterEach(() => {
		clock.restore();
	});

	it('emails a code to the user and returns the challenge to answer', async () => {
		challenges.createTwoFactorChallenge.resolves('challenge-id');
		const user = await makeUser();

		await expect(new EmailCheckForOAuth().sendTwoFactorChallenge(user)).to.eventually.equal('challenge-id');

		sinon.assert.calledWithExactly(challenges.createTwoFactorChallenge, user._id, 'email');
		expect(Mailer.send.args.map(([email]) => email.to)).to.deep.equal(['alice@example.com']);
	});

	it('accepts the emailed code for a pending challenge and closes the challenge', async () => {
		challenges.findOneByPendingChallengeId.resolves({ _id: 'challenge-id' });

		await expect(
			new EmailCheckForOAuth().verifyEmailTwoFactorChallenge(await makeUser('123456'), 'challenge-id', '123456'),
		).to.eventually.equal(true);

		sinon.assert.calledWithExactly(challenges.removeByPendingChallengeId, 'challenge-id');
	});

	it('refuses a wrong code and keeps the challenge open', async () => {
		challenges.findOneByPendingChallengeId.resolves({ _id: 'challenge-id' });

		await expect(
			new EmailCheckForOAuth().verifyEmailTwoFactorChallenge(await makeUser('123456'), 'challenge-id', '654321'),
		).to.eventually.equal(false);

		expect(challenges.removeByPendingChallengeId.called).to.be.false;
	});

	it('refuses a challenge that is not pending', async () => {
		challenges.findOneByPendingChallengeId.resolves(null);

		await expect(
			new EmailCheckForOAuth().verifyEmailTwoFactorChallenge(await makeUser('123456'), 'other-id', '123456'),
		).to.eventually.equal(false);
	});

	it('tells the user when the challenge expired', async () => {
		challenges.findOneByPendingChallengeId.resolves({ _id: 'challenge-id', expireAt: new Date(NOW.getTime() - 1) });

		await expect(
			new EmailCheckForOAuth().verifyEmailTwoFactorChallenge(await makeUser('123456'), 'challenge-id', '123456'),
		).to.be.rejected.and.eventually.have.property('error', 'error-challenge-expired');
		expect(challenges.removeByPendingChallengeId.called).to.be.false;
	});
});
