import { createRequire } from 'node:module';
import { before, beforeEach, describe, it } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import {
	getConnectionLoginToken,
	registerConnection,
	releaseConnection,
	seedConnectionLoginToken,
	setConnectionLoginToken,
	stopConnectionLoginTokenWatcher,
} from './connectionTokens.js';
import { processLoginTokenChange } from './loginTokenWatchers.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const findOneByIdAndLoginHashedToken = sinon.stub();

const userId = 'user-id';
const removeTokens = (...kept: string[]) =>
	processLoginTokenChange({ 'services.resume.loginTokens': kept.map((hashedToken) => ({ hashedToken })) }, userId);

const settle = async () => {
	for (let i = 0; i < 3; i++) {
		await new Promise((resolve) => setImmediate(resolve));
	}
};

let lastId = 0;
const registered = () => {
	const connection = { id: `connection-${++lastId}`, close: sinon.stub(), onClose: sinon.stub(), clientAddress: '', httpHeaders: {} };
	registerConnection(connection);
	return connection;
};

describe('connection login tokens', () => {
	const onError = sinon.stub();

	before(() => {
		mockModel('Users', { findOneByIdAndLoginHashedToken });
	});

	beforeEach(() => {
		findOneByIdAndLoginHashedToken.reset();
		findOneByIdAndLoginHashedToken.resolves({ _id: userId });
		onError.reset();
	});

	it('ignores a token set on a connection that was never registered', async () => {
		const connection = { id: 'unregistered', close: sinon.stub() };

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		await settle();

		expect(getConnectionLoginToken('unregistered')).to.be.undefined;
		expect(findOneByIdAndLoginHashedToken.called).to.be.false;
	});

	it('closes the connection when its token is removed', async () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		await settle();
		removeTokens('other');

		expect(getConnectionLoginToken(connection.id)).to.equal('hashed');
		expect(findOneByIdAndLoginHashedToken.calledOnceWithExactly(userId, 'hashed', { projection: { _id: 1 } })).to.be.true;
		expect(connection.close.calledOnce).to.be.true;
	});

	it('arms the watcher after the token is set, not before', () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);

		expect(findOneByIdAndLoginHashedToken.called).to.be.false;
	});

	it('closes the connection at once when the token is already gone when armed', async () => {
		findOneByIdAndLoginHashedToken.resolves(null);
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		await settle();

		expect(connection.close.calledOnce).to.be.true;
	});

	it('closes the connection at once when a token is set without a user', async () => {
		const connection = registered();

		setConnectionLoginToken(null, connection, 'hashed', onError);
		await settle();

		expect(findOneByIdAndLoginHashedToken.called).to.be.false;
		expect(connection.close.calledOnce).to.be.true;
	});

	it('stops the old watcher when a newer token is set', async () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'old', onError);
		await settle();
		setConnectionLoginToken(userId, connection, 'new', onError);
		await settle();
		removeTokens('new');

		expect(getConnectionLoginToken(connection.id)).to.equal('new');
		expect(connection.close.called).to.be.false;
	});

	it('stops the watcher and forgets the token when the token is cleared', async () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		await settle();
		setConnectionLoginToken(userId, connection, null, onError);
		await settle();
		removeTokens();

		expect(getConnectionLoginToken(connection.id)).to.be.undefined;
		expect(findOneByIdAndLoginHashedToken.calledOnce).to.be.true;
		expect(connection.close.called).to.be.false;
	});

	it('keeps only the newest of two sets racing to arm', async () => {
		let resolveOld!: (user: unknown) => void;
		findOneByIdAndLoginHashedToken.withArgs(userId, 'old').returns(
			new Promise((resolve) => {
				resolveOld = resolve;
			}),
		);
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'old', onError);
		await settle();
		setConnectionLoginToken(userId, connection, 'new', onError);
		await settle();
		resolveOld({ _id: userId });
		await settle();
		removeTokens('new');

		expect(connection.close.called).to.be.false;

		removeTokens();

		expect(connection.close.calledOnce).to.be.true;
	});

	it('does not close the connection for a token found gone after a newer set', async () => {
		let resolveOld!: (user: unknown) => void;
		findOneByIdAndLoginHashedToken.withArgs(userId, 'old').returns(
			new Promise((resolve) => {
				resolveOld = resolve;
			}),
		);
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'old', onError);
		await settle();
		setConnectionLoginToken(userId, connection, null, onError);
		resolveOld(null);
		await settle();

		expect(connection.close.called).to.be.false;
	});

	it('arms the watcher when the token is seeded between the set and the arm', async () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		seedConnectionLoginToken(connection, 'hashed');
		await settle();
		removeTokens();

		expect(connection.close.calledOnce).to.be.true;
	});

	it('seeds the token of an unregistered connection, clearing it on an anonymous call', () => {
		const connection = { id: 'seeded', close: sinon.stub() };

		seedConnectionLoginToken(connection, 'hashed');
		expect(getConnectionLoginToken('seeded')).to.equal('hashed');

		seedConnectionLoginToken(connection);
		expect(getConnectionLoginToken('seeded')).to.be.undefined;
		releaseConnection('seeded');
	});

	it('stops the watcher and forgets the connection when released', async () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		await settle();
		releaseConnection(connection.id);
		removeTokens();
		setConnectionLoginToken(userId, connection, 'again', onError);
		await settle();

		expect(getConnectionLoginToken(connection.id)).to.be.undefined;
		expect(findOneByIdAndLoginHashedToken.calledOnce).to.be.true;
		expect(connection.close.called).to.be.false;
	});

	it('cancels a pending arm when released', async () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		releaseConnection(connection.id);
		await settle();

		expect(findOneByIdAndLoginHashedToken.called).to.be.false;
	});

	it('stops only the watcher, keeping the token, when asked to', async () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		await settle();
		stopConnectionLoginTokenWatcher(connection.id);
		removeTokens();

		expect(getConnectionLoginToken(connection.id)).to.equal('hashed');
		expect(connection.close.called).to.be.false;
	});

	it('cancels a pending arm when the watcher is stopped before it runs', async () => {
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		stopConnectionLoginTokenWatcher(connection.id);
		await settle();
		removeTokens();

		expect(findOneByIdAndLoginHashedToken.called).to.be.false;
		expect(getConnectionLoginToken(connection.id)).to.equal('hashed');
		expect(connection.close.called).to.be.false;
	});

	it('cancels a pending arm when the watcher is stopped during its user lookup', async () => {
		const lookup = Promise.withResolvers<{ _id: string }>();
		findOneByIdAndLoginHashedToken.returns(lookup.promise);
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		await settle();
		stopConnectionLoginTokenWatcher(connection.id);
		lookup.resolve({ _id: userId });
		await settle();
		removeTokens();

		expect(findOneByIdAndLoginHashedToken.calledOnce).to.be.true;
		expect(connection.close.called).to.be.false;
	});

	it('hands a failed arm to onError', async () => {
		const error = new Error('db down');
		findOneByIdAndLoginHashedToken.rejects(error);
		const connection = registered();

		setConnectionLoginToken(userId, connection, 'hashed', onError);
		await settle();

		expect(onError.calledOnceWithExactly('Exception in defer callback', error)).to.be.true;
		expect(connection.close.called).to.be.false;
	});
});
