import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { Session } from '@rocket.chat/ddp-server';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();
const loginMethod = sandbox.stub();
const logoutMethod = sandbox.stub();
const connectionTokens = { seed: sandbox.stub() };
const connection = { id: 'connection-id' };

const session = { userId: 'user-id', userToken: 'hashed-token' } as Session;

describe('sessionAccounts', () => {
	let sessionAccounts: typeof import('./sessionAccounts').sessionAccounts;
	let hashLoginToken: typeof import('@rocket.chat/accounts').hashLoginToken;
	let onError: typeof import('../auth/login/loginContext').onError;

	before(async () => {
		const accounts = await import('@rocket.chat/accounts');
		({ hashLoginToken } = accounts);
		mock.module('@rocket.chat/accounts', { exports: { ...accounts, loginMethod, logoutMethod } });
		mock.module('./sessions', { exports: { connectionTokens } });
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: {} } });
		mock.module('../methods/invokeMethod', { exports: { invokeMethod: sinon.stub() } });
		mock.module('./meteorConnection', { exports: { getMeteorConnection: () => connection } });
		mock.module('../error-handler/reportException', { exports: { reportException: sinon.stub() } });
		mock.module('../../settings', { exports: { settings: { get: (id: string) => (id === 'Accounts_LoginExpiration' ? 30 : undefined) } } });
		({ onError } = await import('../auth/login/loginContext'));
		({ sessionAccounts } = await import('./sessionAccounts'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => sandbox.reset());

	it('logs in through loginMethod, not Meteor, after seeding the session token', async () => {
		const result = { id: 'user-id', token: 'token', tokenExpires: new Date(), type: 'resume' };
		loginMethod.resolves(result);

		expect(await sessionAccounts.login(session, [{ resume: 'token' }])).to.deep.equal({ result, hashedToken: hashLoginToken('token') });

		sinon.assert.calledOnceWithExactly(connectionTokens.seed, connection, 'hashed-token');
		sinon.assert.calledOnceWithExactly(
			loginMethod,
			{ connection, userId: 'user-id', setUserId: sinon.match.func },
			{ resume: 'token' },
			{ onError, loginExpirationInDays: 30, connectionTokens },
		);
		sinon.assert.callOrder(connectionTokens.seed, loginMethod);
	});

	it('logs out through logoutMethod after seeding the session token', async () => {
		logoutMethod.resolves();

		await sessionAccounts.logout(session);

		sinon.assert.calledOnceWithExactly(connectionTokens.seed, connection, 'hashed-token');
		sinon.assert.calledOnceWithExactly(
			logoutMethod,
			{ connection, userId: 'user-id', setUserId: sinon.match.func },
			sinon.match({ onError, connectionTokens }),
		);
		sinon.assert.callOrder(connectionTokens.seed, logoutMethod);
	});

	it('hands the client a client-safe error', async () => {
		loginMethod.rejects({ errorType: 'Meteor.Error', error: 'error-invalid-login-attempt', reason: 'Invalid Login Attempt' });

		const error = await sessionAccounts.login(session, [{ resume: 'token' }]).catch((e: unknown) => e);

		expect(error).to.be.instanceOf(ClientSafeError).and.include({ error: 'error-invalid-login-attempt', reason: 'Invalid Login Attempt' });
	});
});
