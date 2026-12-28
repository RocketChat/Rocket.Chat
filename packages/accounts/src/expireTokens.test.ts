import { createRequire } from 'node:module';
import { afterEach, before, beforeEach, describe, it } from 'node:test';

import sinon from 'sinon';

import { startTokenExpiry } from './expireTokens.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const START = Date.parse('2026-01-01T00:00:00Z');

const Users = {
	unsetPasswordResetTokensOlderThan: sinon.stub(),
	unsetPasswordEnrollTokensOlderThan: sinon.stub(),
	removeEmailVerificationTokensOlderThan: sinon.stub(),
};
const expireLoginTokens = sinon.stub();
const onError = sinon.stub();
const steps = [
	expireLoginTokens,
	Users.unsetPasswordResetTokensOlderThan,
	Users.unsetPasswordEnrollTokensOlderThan,
	Users.removeEmailVerificationTokensOlderThan,
];

describe('token expiry', () => {
	let clock: sinon.SinonFakeTimers;

	before(() => mockModel('Users', Users));

	beforeEach(() => {
		[...steps, onError].forEach((stub) => stub.reset());
		clock = sinon.useFakeTimers({ now: START, toFake: ['Date', 'setInterval', 'clearInterval'] });
		startTokenExpiry(expireLoginTokens, onError);
	});

	afterEach(() => clock.restore());

	it('expires every kind of token in order, every 10 minutes', async () => {
		await clock.tickAsync(10 * MINUTE - 1);
		sinon.assert.notCalled(expireLoginTokens);

		await clock.tickAsync(1);

		const now = START + 10 * MINUTE;
		sinon.assert.callOrder(...steps);
		sinon.assert.calledOnceWithExactly(Users.unsetPasswordResetTokensOlderThan, new Date(now - 3 * DAY));
		sinon.assert.calledOnceWithExactly(Users.unsetPasswordEnrollTokensOlderThan, new Date(now - 30 * DAY));
		sinon.assert.calledOnceWithExactly(Users.removeEmailVerificationTokensOlderThan, new Date(now - 3 * DAY));

		await clock.tickAsync(10 * MINUTE);
		sinon.assert.calledTwice(expireLoginTokens);
	});

	it('reports a step that fails and runs the next ones', async () => {
		const error = new Error('db down');
		expireLoginTokens.rejects(error);
		Users.unsetPasswordResetTokensOlderThan.rejects(error);

		await clock.tickAsync(10 * MINUTE);

		sinon.assert.calledTwice(onError);
		sinon.assert.alwaysCalledWithExactly(onError, 'Exception while expiring tokens', error);
		sinon.assert.calledOnce(Users.unsetPasswordEnrollTokensOlderThan);
		sinon.assert.calledOnce(Users.removeEmailVerificationTokensOlderThan);
	});
});
