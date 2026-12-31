import { createRequire } from 'node:module';
import { before, beforeEach, describe, it } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { expect } from 'chai';
import sinon from 'sinon';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const context = { onError: sinon.stub(), loginExpirationInDays: undefined };

describe('login handlers', () => {
	let handlers: typeof import('./handlers.js');
	let loadCount = 0;

	before(() => {
		mockModel('Users', {});
	});

	beforeEach(async () => {
		handlers = await import(`./handlers.js?test=${++loadCount}`);
	});

	it('asks each handler in order and answers with the first result, typed with its name', async () => {
		const first = sinon.stub().returns(undefined);
		const second = sinon.stub().resolves({ userId: 'user-id' });
		const third = sinon.stub().returns({ userId: 'other' });
		handlers.registerLoginHandler('first', first);
		handlers.registerLoginHandler('second', second);
		handlers.registerLoginHandler('third', third);

		expect(await handlers.runLoginHandlers({}, { custom: true }, context)).to.deep.equal({ userId: 'user-id', type: 'second' });
		sinon.assert.callOrder(first, second);
		expect(third.called).to.be.false;
	});

	it('turns a throw into the result { error, type: name }', async () => {
		const error = new Error('boom');
		handlers.registerLoginHandler('thrower', () => {
			throw error;
		});

		const result = await handlers.runLoginHandlers({}, { custom: true }, context);

		expect(result).to.deep.equal({ error, type: 'thrower' });
		expect(result.error).to.equal(error);
	});

	it('sets the type only when the handler left it out', async () => {
		handlers.registerLoginHandler('named', () => ({ type: 'custom', userId: 'user-id' }));

		expect(await handlers.runLoginHandlers({}, { custom: true }, context)).to.deep.equal({ type: 'custom', userId: 'user-id' });
	});

	it('throws when a handler returns a falsy value other than undefined', async () => {
		handlers.registerLoginHandler('broken', () => null as never);

		const error = await handlers.runLoginHandlers({}, { custom: true }, context).catch((e: unknown) => e);

		expect(error)
			.to.be.instanceOf(ClientSafeError)
			.and.include({ error: 400, reason: 'A login handler should return a result or undefined' });
	});

	it('answers an unrecognized request with type null and the undisclosing 401 "User not found"', async () => {
		const result = await handlers.runLoginHandlers({}, { custom: true }, context);

		expect(result.type).to.be.null;
		expect(result.error).to.be.instanceOf(ClientSafeError).and.include({ error: 401, reason: 'User not found' });
	});

	it('replaces a client-safe error of any handler with 401 "User not found"', async () => {
		handlers.registerLoginHandler('refusing', () => ({ userId: 'user-id', error: new ClientSafeError(403, 'Forbidden') }));

		const result = await handlers.runLoginHandlers({}, { custom: true }, context);

		expect(result).to.include({ userId: 'user-id', type: 'refusing' });
		expect(result.error).to.include({ error: 401, reason: 'User not found' });
	});

	it('calls handlers with the invocation as this, then the options and the context', async () => {
		const invocation = { connection: { id: 'connection-id' } };
		const options = { custom: true };
		const handler = sinon.stub().returns({ userId: 'user-id' });
		handlers.registerLoginHandler('spy', handler);

		await handlers.runLoginHandlers(invocation, options, context);

		expect(handler.calledOn(invocation)).to.be.true;
		expect(handler.calledOnceWithExactly(options, context)).to.be.true;
	});
});
