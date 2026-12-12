import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { MoleculerBroker } from '@rocket.chat/network-broker';
import { expect } from 'chai';
import { ServiceBroker } from 'moleculer';
import sinon from 'sinon';

describe('session logout', () => {
	const routes: Record<string, (this: { userId: string; bodyParams: { sessionId: string } }) => Promise<unknown>> = {};
	const transport = new ServiceBroker({ logger: false, skipProcessEventRegistration: true });
	const broadcast = sinon.stub(transport, 'broadcast');
	const unsetOneLoginToken = sinon.stub().resolves();
	const logoutByloginTokenAndUserId = sinon.stub().resolves();
	const session = { userId: 'owner', sessionId: 'session', loginToken: 'token' };

	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: new MoleculerBroker(transport) } });
		mockModel('Users', { unsetOneLoginToken });
		mockModel('Sessions', {
			findOneBySessionIdAndUserId: sinon.stub().resolves(session),
			findOneBySessionId: sinon.stub().resolves(session),
			logoutByloginTokenAndUserId,
		});
		mock.module('@rocket.chat/license', { exports: { License: { hasModule: () => true } } });
		const ajv = { compile: sinon.stub() };
		mock.module('@rocket.chat/rest-typings', { exports: { ajv, ajvQuery: ajv } });
		mock.module('../../../server/api/lib/getPaginationItems', { exports: { getPaginationItems: sinon.stub() } });
		const v1 = {
			get: sinon.stub(),
			post: (path: string, _options: unknown, action: (typeof routes)[string]) => {
				routes[path] = action;
			},
			success: (body: unknown) => body,
			internalError: (error: string) => ({ statusCode: 500, error }),
		};
		mock.module('../../../server/api/api', { exports: { API: { v1 } } });
		await import('./sessions');
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		broadcast.reset();
		unsetOneLoginToken.resetHistory();
		logoutByloginTokenAndUserId.resetHistory();
	});

	for (const [path, userId] of [
		['sessions/logout.me', 'owner'],
		['sessions/logout', 'admin'],
	]) {
		it(`revokes the token and reports a failed disconnect for ${path}`, async () => {
			broadcast.rejects(new Error('broker unavailable'));
			const result = await routes[path].call({ userId, bodyParams: { sessionId: 'session' } });

			expect(broadcast.args).to.deep.equal([['user.forceLogout', ['owner', 'session']]]);
			sinon.assert.calledOnceWithExactly(unsetOneLoginToken, 'owner', 'token');
			sinon.assert.calledOnceWithExactly(logoutByloginTokenAndUserId, {
				userId: 'owner',
				loginToken: 'token',
				...(userId === 'admin' && { logoutBy: 'admin' }),
			});
			expect(result).to.have.property('statusCode', 500);
		});

		it(`returns the session ID when ${path} sends the disconnect`, async () => {
			broadcast.resolves();
			const result = await routes[path].call({ userId, bodyParams: { sessionId: 'session' } });

			expect(result).to.deep.equal({ sessionId: 'session' });
		});
	}
});
