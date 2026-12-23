import { createRequire } from 'node:module';
import { before, beforeEach, describe, it } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { expect } from 'chai';
import sinon from 'sinon';

import { runLoginHandlers } from './handlers.js';
import { hashLoginToken } from './loginTokens.js';
import { resumeLoginHandler } from './resumeHandler.js';
import { LoginValidationError } from './schemas.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const findOneByHashedResumeToken = sinon.stub();
const findOneByHashedOrPlainResumeToken = sinon.stub();
const addHashedResumeToken = sinon.stub();
const removePlainResumeToken = sinon.stub();

const dayMs = 86_400_000;
const token = 'resume-token';
const hashedToken = hashLoginToken(token);

const contextWith = (loginExpirationInDays?: number) => ({ onError: sinon.stub(), loginExpirationInDays });

describe('resume login handler', () => {
	before(() => {
		mockModel('Users', { findOneByHashedResumeToken, findOneByHashedOrPlainResumeToken, addHashedResumeToken, removePlainResumeToken });
	});

	beforeEach(() => {
		[findOneByHashedResumeToken, findOneByHashedOrPlainResumeToken, addHashedResumeToken, removePlainResumeToken].forEach((stub) =>
			stub.reset(),
		);
		findOneByHashedResumeToken.resolves(null);
		findOneByHashedOrPlainResumeToken.resolves(null);
	});

	const userWith = (loginToken: Record<string, unknown>) => ({ _id: 'user-id', services: { resume: { loginTokens: [loginToken] } } });

	it('leaves requests without a resume token to the other handlers', async () => {
		expect(await resumeLoginHandler({ resume: '' }, contextWith())).to.be.undefined;
		expect(findOneByHashedResumeToken.called).to.be.false;
	});

	it('fails a non-string token as the result { error } without querying', async () => {
		const result = await runLoginHandlers({}, { resume: 1 }, contextWith());

		expect(result.type).to.equal('resume');
		expect(result.error).to.be.instanceOf(LoginValidationError).and.not.have.property('error');
		expect(findOneByHashedResumeToken.called).to.be.false;
	});

	it('logs in with a hashed token without the fallback lookup or any write', async () => {
		const when = new Date();
		findOneByHashedResumeToken.resolves(userWith({ hashedToken, when }));

		expect(await resumeLoginHandler({ resume: token }, contextWith())).to.deep.equal({
			userId: 'user-id',
			stampedLoginToken: { token, when },
		});
		expect(findOneByHashedResumeToken.calledOnceWithExactly(hashedToken)).to.be.true;
		expect(findOneByHashedOrPlainResumeToken.called).to.be.false;
		expect(addHashedResumeToken.called || removePlainResumeToken.called).to.be.false;
	});

	it('answers an unknown token with "You\'ve been logged out by the server"', async () => {
		const result = await resumeLoginHandler({ resume: token }, contextWith());

		expect(findOneByHashedOrPlainResumeToken.calledOnceWithExactly(hashedToken, token)).to.be.true;
		expect(result).to.have.all.keys('error');
		expect(result?.error).to.be.instanceOf(ClientSafeError).and.include({
			error: 403,
			reason: "You've been logged out by the server. Please log in again.",
		});
	});

	it('answers an expired token with the user and "Your session has expired"', async () => {
		findOneByHashedResumeToken.resolves(userWith({ hashedToken, when: new Date(Date.now() - 91 * dayMs) }));

		const result = await resumeLoginHandler({ resume: token }, contextWith());

		expect(result).to.have.property('userId', 'user-id');
		expect(result?.error)
			.to.be.instanceOf(ClientSafeError)
			.and.include({ error: 403, reason: 'Your session has expired. Please log in again.' });
	});

	it('measures the expiry with the login expiration it is given', async () => {
		findOneByHashedResumeToken.resolves(userWith({ hashedToken, when: new Date(Date.now() - 2 * dayMs) }));

		expect(await resumeLoginHandler({ resume: token }, contextWith(1))).to.have.property('error');
		expect(await resumeLoginHandler({ resume: token }, contextWith(3))).to.not.have.property('error');
	});

	it('accepts a numeric when', async () => {
		const when = Date.now() - dayMs;
		findOneByHashedResumeToken.resolves(userWith({ hashedToken, when }));

		expect(await resumeLoginHandler({ resume: token }, contextWith())).to.deep.equal({
			userId: 'user-id',
			stampedLoginToken: { token, when },
		});
	});

	it('upgrades a plain token by adding its hashed copy, then pulling the plain one', async () => {
		const when = new Date();
		findOneByHashedOrPlainResumeToken.resolves(userWith({ token, when }));

		expect(await resumeLoginHandler({ resume: token }, contextWith())).to.deep.equal({
			userId: 'user-id',
			stampedLoginToken: { token, when },
		});
		expect(addHashedResumeToken.calledOnceWithExactly('user-id', token, { hashedToken, when })).to.be.true;
		expect(removePlainResumeToken.calledOnceWithExactly('user-id', token)).to.be.true;
		sinon.assert.callOrder(addHashedResumeToken, removePlainResumeToken);
	});

	it('writes nothing when the fallback finds a token another connection already hashed', async () => {
		const when = new Date();
		findOneByHashedOrPlainResumeToken.resolves(userWith({ hashedToken, when }));

		expect(await resumeLoginHandler({ resume: token }, contextWith())).to.deep.equal({
			userId: 'user-id',
			stampedLoginToken: { token, when },
		});
		expect(addHashedResumeToken.called || removePlainResumeToken.called).to.be.false;
	});
});
