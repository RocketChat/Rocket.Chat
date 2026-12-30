import { createRequire } from 'node:module';
import { afterEach, before, beforeEach, describe, it } from 'node:test';

import sinon from 'sinon';

import { startTokenExpiry } from './expireTokens.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const START = Date.parse('2026-01-01T00:00:00Z');

const getLoginExpiration = sinon.stub();
const Users = {
	findWithLoginTokensOlderThan: sinon.stub(),
	removeLoginTokensOlderThan: sinon.stub(),
	unsetPasswordResetTokensOlderThan: sinon.stub(),
	unsetPasswordEnrollTokensOlderThan: sinon.stub(),
	removeEmailVerificationTokensOlderThan: sinon.stub(),
};
const onError = sinon.stub();
const steps = [
	Users.removeLoginTokensOlderThan,
	Users.unsetPasswordResetTokensOlderThan,
	Users.unsetPasswordEnrollTokensOlderThan,
	Users.removeEmailVerificationTokensOlderThan,
];

describe('token expiry', () => {
	let clock: sinon.SinonFakeTimers;

	before(() => {
		mockModel('Users', Users);
		mockModel('Settings', { getValueById: getLoginExpiration });
	});

	beforeEach(() => {
		[...steps, onError].forEach((stub) => stub.reset());
		getLoginExpiration.resolves(30);
		Users.findWithLoginTokensOlderThan.returns({ toArray: async () => [] });
		clock = sinon.useFakeTimers({ now: START, toFake: ['Date', 'setInterval', 'clearInterval'] });
		startTokenExpiry(onError);
	});

	afterEach(() => clock.restore());

	it('expires every kind of token in order, every 10 minutes', async () => {
		await clock.tickAsync(10 * MINUTE - 1);
		sinon.assert.notCalled(Users.removeLoginTokensOlderThan);

		await clock.tickAsync(1);

		const now = START + 10 * MINUTE;
		sinon.assert.callOrder(...steps);
		sinon.assert.calledOnceWithExactly(Users.removeLoginTokensOlderThan, new Date(now - 30 * DAY));
		sinon.assert.calledOnceWithExactly(Users.unsetPasswordResetTokensOlderThan, new Date(now - 3 * DAY));
		sinon.assert.calledOnceWithExactly(Users.unsetPasswordEnrollTokensOlderThan, new Date(now - 30 * DAY));
		sinon.assert.calledOnceWithExactly(Users.removeEmailVerificationTokensOlderThan, new Date(now - 3 * DAY));

		await clock.tickAsync(10 * MINUTE);
		sinon.assert.calledTwice(Users.removeLoginTokensOlderThan);
	});

	it('reports a step that fails and runs the next ones', async () => {
		const error = new Error('db down');
		Users.removeLoginTokensOlderThan.rejects(error);
		Users.unsetPasswordResetTokensOlderThan.rejects(error);

		await clock.tickAsync(10 * MINUTE);

		sinon.assert.calledTwice(onError);
		sinon.assert.alwaysCalledWithExactly(onError, 'Exception while expiring tokens', error);
		sinon.assert.calledOnce(Users.unsetPasswordEnrollTokensOlderThan);
		sinon.assert.calledOnce(Users.removeEmailVerificationTokensOlderThan);
	});
});
