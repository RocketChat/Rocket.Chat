import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services/dist/ClientSafeError';
import type { SettingValue } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import bcrypt from 'bcrypt';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';
import sinon from 'sinon';

import type { TwoFactorUser } from './ICodeCheck';
import { createFakeUser } from '../../../../tests/mocks/data';
import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
let clock: sinon.SinonFakeTimers;
let EmailCheckForOAuth: typeof import('./EmailCheckForOAuth').EmailCheckForOAuth;
const settings = { get: mocks.fn<(key: string) => SettingValue>() };
const Mailer = { send: mocks.fn<typeof import('../../notifications/email/api').send>() };

const NOW = new Date('2026-10-15T12:00:00.000Z');
const FIVE_MINUTES = 5 * 60 * 1000;

const workspaceSettings: Record<string, SettingValue> = {
	Accounts_TwoFactorAuthentication_By_Email_Enabled: true,
	Accounts_TwoFactorAuthentication_By_Email_Code_Expiration: '3600',
	Accounts_TwoFactorAuthentication_Max_Invalid_Email_Code_Attempts: 5,
	From_Email: 'no-reply@example.com',
};

const users = {
	addEmailCodeByUserId: mocks.fn<(userId: string, hash: string, expire: Date, notSentSince: Date) => Promise<{ modifiedCount: number }>>(),
	removeEmailCodeOfUserId: mocks.fn(),
	removeExpiredEmailCodeOfUserId: mocks.fn(),
	incrementInvalidEmailCodeAttempt: mocks.fn(),
	maxInvalidEmailCodeAttemptsReached: mocks.fn<(userId: string, maxAttempts: number) => Promise<boolean>>(),
};

const challenges = {
	createTwoFactorChallenge: mocks.fn<(...args: unknown[]) => Promise<unknown>>(),
	findOneByPendingChallengeId: mocks.fn<(...args: unknown[]) => Promise<unknown>>(),
	removeByPendingChallengeId: mocks.fn(),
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
		mocks.clearAllMocks();
		clock = sinon.useFakeTimers({ now: NOW, toFake: ['Date'] });
		settings.get.mockImplementation((key: string) => workspaceSettings[key]);
		users.addEmailCodeByUserId.mockResolvedValue({ modifiedCount: 1 });
	});

	afterEach(() => {
		clock.restore();
	});

	it('emails a code to the user and returns the challenge to answer', async () => {
		challenges.createTwoFactorChallenge.mockResolvedValue('challenge-id');
		const user = await makeUser();

		await expect(new EmailCheckForOAuth().sendTwoFactorChallenge(user)).resolves.toBe('challenge-id');

		expect(challenges.createTwoFactorChallenge).toHaveBeenCalledWith(user._id, 'email');
		expect(Mailer.send.mock.calls.map(([email]) => email.to)).toEqual(['alice@example.com']);
	});

	it('accepts the emailed code for a pending challenge and closes the challenge', async () => {
		challenges.findOneByPendingChallengeId.mockResolvedValue({ _id: 'challenge-id' });

		await expect(new EmailCheckForOAuth().verifyEmailTwoFactorChallenge(await makeUser('123456'), 'challenge-id', '123456')).resolves.toBe(
			true,
		);

		expect(challenges.removeByPendingChallengeId).toHaveBeenCalledWith('challenge-id');
	});

	it('refuses a wrong code and keeps the challenge open', async () => {
		challenges.findOneByPendingChallengeId.mockResolvedValue({ _id: 'challenge-id' });

		await expect(new EmailCheckForOAuth().verifyEmailTwoFactorChallenge(await makeUser('123456'), 'challenge-id', '654321')).resolves.toBe(
			false,
		);

		expect(challenges.removeByPendingChallengeId).not.toHaveBeenCalled();
	});

	it('refuses a challenge that is not pending', async () => {
		challenges.findOneByPendingChallengeId.mockResolvedValue(null);

		await expect(new EmailCheckForOAuth().verifyEmailTwoFactorChallenge(await makeUser('123456'), 'other-id', '123456')).resolves.toBe(
			false,
		);
	});

	it('tells the user when the challenge expired', async () => {
		challenges.findOneByPendingChallengeId.mockResolvedValue({ _id: 'challenge-id', expireAt: new Date(NOW.getTime() - 1) });

		await expect(
			new EmailCheckForOAuth().verifyEmailTwoFactorChallenge(await makeUser('123456'), 'challenge-id', '123456'),
		).rejects.toMatchObject({ error: 'error-challenge-expired' });
		expect(challenges.removeByPendingChallengeId).not.toHaveBeenCalled();
	});
});
