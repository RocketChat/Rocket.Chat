import { after, before, describe, it, mock } from 'node:test';

import { hashLoginToken } from '@rocket.chat/accounts';
import { ClientSafeError } from '@rocket.chat/core-services';
import { createNodeServer, createRootApp, mountRouter } from '@rocket.chat/http-router';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';

import type { APIClass } from './ApiClass';

const mockSettingsStore = new Map<string, unknown>([
	['API_Enable_Rate_Limiter', false],
	['Accounts_LoginExpiration', 30],
]);

const mockLogin = sinon.stub();
const logoutSession = sinon.stub();
const user = { _id: 'user-id', username: 'alice' };

let api: APIClass<'/auth-test'>;
let app: ReturnType<typeof createNodeServer>;
let loginContext: ReturnType<typeof import('../lib/auth/login/loginContext').getLoginContext>;

describe('APIClass login and logout', () => {
	before(async () => {
		const accounts = await import('@rocket.chat/accounts');
		mock.module('@rocket.chat/accounts', { exports: { ...accounts, loginMethod: mockLogin } });
		mock.module('../lib/http/httpServer', { exports: { httpApp: createRootApp() } });
		mock.module('../../rocketchat.info', { exports: { Info: { version: '0.0.0' } } });
		mock.module('../settings', {
			exports: {
				settings: {
					get: (id: string) => mockSettingsStore.get(id),
					watch: sinon.stub(),
					watchMultiple: sinon.stub(),
					watchByRegex: sinon.stub(),
					getByRegexp: sinon.stub().returns([]),
				},
			},
		});
		mock.module('../lib/error-handler/reportException', { exports: { reportException: sinon.stub() } });
		mock.module('../lib/notifyListener', { exports: { notifyOnUserChangeAsync: sinon.stub() } });
		mock.module('./lib/getUserInfo', { exports: { getUserInfo: (u: unknown) => u } });
		mockModel('Users', { findOne: sinon.stub().resolves(user), updateOne: sinon.stub() });
		mockModel('TwoFactorChallenges', { findOneByPendingChallengeId: sinon.stub().resolves(null) });
		mockModel('Sessions', { logoutBySessionIdAndUserId: logoutSession });

		loginContext = (await import('../lib/auth/login/loginContext')).getLoginContext();
		const { API } = await import('./api');
		await import('./v1/twoFactorChallenges');
		const { APIClass } = await import('./ApiClass');

		api = new APIClass({ apiPath: 'auth-test', useDefaultAuth: true, prettyJson: false });
		sinon.stub(api, 'authenticatedRoute').resolves(user as Awaited<ReturnType<typeof api.authenticatedRoute>>);
		const root = createRootApp();
		mountRouter(root, api.router);
		mountRouter(root, API.v1.router);
		app = createNodeServer(root);
	});
	after(() => {
		mock.restoreAll();
		sinon.restore();
	});

	it('passes provider-specific login fields through and returns the authenticated user', async () => {
		mockLogin.onFirstCall().resolves({ id: user._id, token: 'session-token' });
		const response = await request(app).post('/auth-test/login').send({ resume: 'resume-token' }).expect(200);
		const [[invocation, options, context]] = mockLogin.args;
		expect(options).to.deep.equal({ resume: 'resume-token' });
		expect(invocation).to.have.all.keys('connection');
		expect(invocation.connection).to.include({ clientAddress: '' }).and.not.have.property('token');
		expect(context).to.deep.equal(loginContext);
		expect(response.body).to.deep.equal({
			success: true,
			status: 'success',
			data: { userId: user._id, authToken: 'session-token', me: user },
		});
	});

	it('keeps challenge details in the unauthorized login response', async () => {
		mockLogin.reset();
		mockLogin.rejects(new ClientSafeError('totp-required', 'Code required', { method: 'email' }));
		const response = await request(app).post('/auth-test/login').send({ username: 'alice', password: 'password' }).expect(401);
		expect(response.body).to.deep.include({ success: false, error: 'totp-required', details: { method: 'email' } });
	});

	(['post', 'get'] as const).forEach((method) => {
		it(`invalidates the session and keeps the empty ${method} logout response`, async () => {
			logoutSession.resetHistory();
			const token = `${method}-session-token`;
			const response = await request(app)[method]('/auth-test/logout').set('x-auth-token', token).expect(200);
			expect(response.text).to.equal('');
			const operation = api.router.typedRoutes['/auth-test/logout'][method];
			expect(operation.responses[200]).to.not.have.property('content');
			expect(Boolean(operation.deprecated)).to.equal(method === 'get');
			expect(logoutSession.calledOnceWithExactly({ userId: user._id, loginToken: hashLoginToken(token) })).to.be.true;
		});
	});

	it('ends the session of a user who has not chosen a username yet', async () => {
		logoutSession.resetHistory();
		(api.authenticatedRoute as sinon.SinonStub).onCall((api.authenticatedRoute as sinon.SinonStub).callCount).resolves({ _id: 'new-user' });
		await request(app).post('/auth-test/logout').set('x-auth-token', 'new-user-token').expect(200);
		expect(logoutSession.calledOnceWithExactly({ userId: 'new-user', loginToken: hashLoginToken('new-user-token') })).to.be.true;
	});

	it('requires a verification code before looking up a two-factor challenge', async () => {
		const response = await request(app).post('/v1/twoFactorChallenges.verifyChallenge').send({ challengeId: 'challenge' }).expect(400);
		expect(response.body.errorType).to.equal('error-invalid-params');
	});

	['sendEmailCode', 'verifyChallenge'].forEach((route) => {
		it(`does not accept an unknown ${route} challenge`, async () => {
			const response = await request(app)
				.post(`/v1/twoFactorChallenges.${route}`)
				.send(route === 'sendEmailCode' ? { challengeId: 'missing' } : { challengeId: 'missing', code: '123456' })
				.expect(400);
			expect(response.body.errorType).to.equal('error-challenge-not-found');
		});
	});
});
