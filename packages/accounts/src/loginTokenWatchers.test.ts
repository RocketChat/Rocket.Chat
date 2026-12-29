import { createRequire } from 'node:module';
import { before, beforeEach, describe, it } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { processLoginTokenChange, watchLoginToken } from './loginTokenWatchers.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const findOneByIdAndLoginHashedToken = sinon.stub();

const tokensDiff = (...hashedTokens: string[]) => ({ 'services.resume.loginTokens': hashedTokens.map((hashedToken) => ({ hashedToken })) });

describe('login token watchers', () => {
	before(() => {
		mockModel('Users', { findOneByIdAndLoginHashedToken });
	});

	beforeEach(() => {
		findOneByIdAndLoginHashedToken.reset();
		findOneByIdAndLoginHashedToken.resolves({ _id: 'user-id' });
	});

	it('looks the token up once and reports it removed at once when the user no longer holds it', async () => {
		findOneByIdAndLoginHashedToken.resolves(null);
		const onRemoved = sinon.stub();

		await watchLoginToken('gone-user', 'hashed', onRemoved);
		processLoginTokenChange(tokensDiff(), 'gone-user');

		expect(findOneByIdAndLoginHashedToken.calledOnceWithExactly('gone-user', 'hashed', { projection: { _id: 1 } })).to.be.true;
		expect(onRemoved.calledOnce).to.be.true;
	});

	it('reports the token removed at once, without a lookup, when there is no user', async () => {
		const onRemoved = sinon.stub();

		await watchLoginToken(null, 'hashed', onRemoved);

		expect(findOneByIdAndLoginHashedToken.called).to.be.false;
		expect(onRemoved.calledOnce).to.be.true;
	});

	it('reports the token removed once when a change leaves it out', async () => {
		const onRemoved = sinon.stub();
		await watchLoginToken('removed-user', 'hashed', onRemoved);

		processLoginTokenChange(tokensDiff('other'), 'removed-user');
		processLoginTokenChange(tokensDiff(), 'removed-user');

		expect(onRemoved.calledOnce).to.be.true;
	});

	it('reports the token removed when the change unsets every login token', async () => {
		const onRemoved = sinon.stub();
		await watchLoginToken('unset-user', 'hashed', onRemoved);

		processLoginTokenChange({ 'services.resume.loginTokens': undefined }, 'unset-user');

		expect(onRemoved.calledOnce).to.be.true;
	});

	it('ignores changes that keep the token, touch other fields or belong to another user', async () => {
		const onRemoved = sinon.stub();
		await watchLoginToken('kept-user', 'hashed', onRemoved);

		processLoginTokenChange(tokensDiff('other', 'hashed'), 'kept-user');
		processLoginTokenChange({ status: 'online' }, 'kept-user');
		processLoginTokenChange(tokensDiff(), 'another-user');

		expect(onRemoved.called).to.be.false;
	});

	it('stops reporting once stopped', async () => {
		const onRemoved = sinon.stub();
		const watcher = await watchLoginToken('stopped-user', 'hashed', onRemoved);

		watcher.stop();
		processLoginTokenChange(tokensDiff(), 'stopped-user');

		expect(onRemoved.called).to.be.false;
	});
});
