import { createRequire } from 'node:module';
import { before, beforeEach, describe, it } from 'node:test';

import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { hashLoginToken } from './loginTokens.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const DAY = 24 * 60 * 60 * 1000;

const user = { _id: 'user-id' } as IUser;
const Users = {
	findOneById: sinon.stub(),
	addLoginToken: sinon.stub(),
	removeNonLoginTokensExcept: sinon.stub(),
	unsetLoginTokens: sinon.stub(),
};

const onLogout = sinon.stub();
const onError = sinon.stub();
const connectionTokens = { get: sinon.stub(), set: sinon.stub() };
const context = { onError, loginExpirationInDays: 30, connectionTokens };

const rejection = (result: Promise<unknown>) =>
	result.then(
		() => expect.fail('expected a rejection'),
		(error: unknown) => error,
	);

describe('token methods', () => {
	let accounts: typeof import('./index.js');
	let connection: IMethodConnection;
	let setUserId: sinon.SinonStub;
	let invocation: { connection: IMethodConnection; userId: string | null; setUserId: sinon.SinonStub };

	before(async () => {
		mockModel('Users', Users);
		accounts = await import('./index.js');
		accounts.loginHooks.onLogout(onLogout);
	});

	beforeEach(() => {
		sinon.resetHistory();
		sinon.resetBehavior();
		Users.findOneById.resolves(user);
		connection = { id: 'connection-id', close: sinon.stub(), onClose: sinon.stub(), clientAddress: '', httpHeaders: {} };
		setUserId = sinon.stub();
		invocation = { connection, userId: 'user-id', setUserId };
	});

	describe('getNewToken', () => {
		it('gives the connection a new token that expires with its current one', async () => {
			const when = new Date('2026-01-01T00:00:00Z');
			connectionTokens.get.withArgs('connection-id').returns('current');
			Users.findOneById.resolves({
				_id: 'user-id',
				services: {
					resume: {
						loginTokens: [
							{ hashedToken: 'other', when: new Date() },
							{ hashedToken: 'current', when },
						],
					},
				},
			});

			const result = await accounts.getNewTokenMethod(invocation, context);

			expect(result).to.deep.equal({ id: 'user-id', token: result.token, tokenExpires: new Date(when.getTime() + 30 * DAY) });
			const hashedToken = hashLoginToken(result.token);
			sinon.assert.calledOnceWithExactly(Users.addLoginToken, 'user-id', { hashedToken, when });
			sinon.assert.calledOnceWithExactly(connectionTokens.set, 'user-id', connection, hashedToken, onError);
		});

		it("fails when the connection's token is not one of the user's", async () => {
			connectionTokens.get.returns('unknown');
			Users.findOneById.resolves({ _id: 'user-id', services: { resume: { loginTokens: [{ hashedToken: 'other', when: new Date() }] } } });

			expect(await rejection(accounts.getNewTokenMethod(invocation, context))).to.include({ error: 'Invalid login token' });
			expect(Users.addLoginToken.called).to.be.false;
		});

		it('fails when nobody is logged in or the user is gone', async () => {
			Users.findOneById.resolves(null);
			expect(await rejection(accounts.getNewTokenMethod(invocation, context))).to.include({ error: 'You are not logged in.' });

			invocation.userId = null;
			expect(await rejection(accounts.getNewTokenMethod(invocation, context))).to.include({ error: 'You are not logged in.' });
		});
	});

	describe('removeOtherTokens', () => {
		it("keeps only the connection's token, or none when it has none", async () => {
			connectionTokens.get.withArgs('connection-id').onFirstCall().returns('current');

			await accounts.removeOtherTokensMethod(invocation, context);
			await accounts.removeOtherTokensMethod(invocation, context);

			expect(Users.removeNonLoginTokensExcept.args).to.deep.equal([
				['user-id', 'current'],
				['user-id', undefined],
			]);
		});

		it('fails when nobody is logged in', async () => {
			invocation.userId = null;

			expect(await rejection(accounts.removeOtherTokensMethod(invocation, context))).to.include({ error: 'You are not logged in.' });
			expect(Users.removeNonLoginTokensExcept.called).to.be.false;
		});
	});

	describe('logoutAllClients', () => {
		it("clears the connection's token and every login token, runs the logout hooks, then clears the user", async () => {
			await accounts.logoutAllClientsMethod(invocation, context);

			sinon.assert.calledOnceWithExactly(connectionTokens.set, 'user-id', connection, null, onError);
			sinon.assert.calledOnceWithExactly(Users.unsetLoginTokens, 'user-id');
			sinon.assert.calledOnceWithExactly(onLogout, { user, connection });
			sinon.assert.calledOnceWithExactly(setUserId, null);
			sinon.assert.callOrder(connectionTokens.set, Users.unsetLoginTokens, onLogout, setUserId);
		});

		it('still runs the logout hooks when the tokens cannot be cleared, then reports the error and fails', async () => {
			const error = new Error('db down');
			Users.unsetLoginTokens.rejects(error);

			expect(await rejection(accounts.logoutAllClientsMethod(invocation, context))).to.include({
				error: 'logout-all-clients-failed',
				reason: 'Failed to log out all clients',
			});

			sinon.assert.calledOnceWithExactly(onError, 'Exception while logging out all clients', error);
			sinon.assert.callOrder(onLogout, onError, setUserId);
		});
	});
});
