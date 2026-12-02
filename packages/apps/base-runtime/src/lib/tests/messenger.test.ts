import * as assert from 'node:assert';
import { after, afterEach, beforeEach, describe, it, mock } from 'node:test';

import { AppObjectRegistry } from '../../AppObjectRegistry';
import { createMockRequest } from '../../handlers/tests/helpers/mod';
import * as Messenger from '../messenger';
import type { RequestContext } from '../requestContext';

describe('Messenger', () => {
	let context: RequestContext;

	beforeEach(() => {
		AppObjectRegistry.clear();
		AppObjectRegistry.set('id', 'test');

		context = createMockRequest({ method: 'test', params: [] });
	});

	after(() => {
		AppObjectRegistry.clear();
	});

	it('should add logs to success responses', async () => {
		const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());
		const { logger } = context.context;

		logger.info('test');

		await Messenger.successResponse({ id: 'test', result: 'test' }, context);

		assert.strictEqual(theSpy.mock.calls.length, 1);

		const [responseArgument] = theSpy.mock.calls[0].arguments;
		const resp = responseArgument as any;

		assert.strictEqual(resp.jsonrpc, '2.0');
		assert.strictEqual(resp.id, 'test');
		assert.strictEqual(resp.result.value, 'test');
		assert.strictEqual(resp.result.logs.appId, 'test');
		assert.strictEqual(resp.result.logs.method, 'test');
		assert.strictEqual(resp.result.logs.entries.length, 1);
		assert.strictEqual(resp.result.logs.entries[0].severity, 'info');
		assert.strictEqual(resp.result.logs.entries[0].method, 'test');
		assert.deepStrictEqual(resp.result.logs.entries[0].args, ['test']);
		assert.strictEqual(resp.result.logs.entries[0].caller, 'anonymous OR constructor');

		theSpy.mock.restore();
	});

	it('should add logs to error responses', async () => {
		const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());
		const { logger } = context.context;

		logger.info('test');

		await Messenger.errorResponse({ id: 'test', error: { code: -32000, message: 'test' } }, context);

		assert.strictEqual(theSpy.mock.calls.length, 1);

		const [responseArgument] = theSpy.mock.calls[0].arguments;
		const resp = responseArgument as any;

		assert.strictEqual(resp.jsonrpc, '2.0');
		assert.strictEqual(resp.id, 'test');
		assert.strictEqual(resp.error.code, -32000);
		assert.strictEqual(resp.error.message, 'test');
		assert.strictEqual(resp.error.data.logs.appId, 'test');
		assert.strictEqual(resp.error.data.logs.method, 'test');
		assert.strictEqual(resp.error.data.logs.entries.length, 1);
		assert.strictEqual(resp.error.data.logs.entries[0].severity, 'info');
		assert.strictEqual(resp.error.data.logs.entries[0].method, 'test');
		assert.deepStrictEqual(resp.error.data.logs.entries[0].args, ['test']);
		assert.strictEqual(resp.error.data.logs.entries[0].caller, 'anonymous OR constructor');

		theSpy.mock.restore();
	});

	describe('meta', () => {
		const meta = { traceId: 'trace-1' };

		it('should forward the meta of a success response', async () => {
			const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			await Messenger.successResponse({ id: 'test', result: 'test', meta }, context);

			const [responseArgument] = theSpy.mock.calls[0].arguments;

			assert.deepStrictEqual((responseArgument as any).meta, meta);

			theSpy.mock.restore();
		});

		it('should forward the meta of an error response', async () => {
			const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			await Messenger.errorResponse({ id: 'test', error: { code: -32000, message: 'test' }, meta }, context);

			const [responseArgument] = theSpy.mock.calls[0].arguments;

			assert.deepStrictEqual((responseArgument as any).meta, meta);

			theSpy.mock.restore();
		});

		it('should forward the meta of a notification', () => {
			const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			Messenger.sendNotification({ method: 'test', params: [], meta });

			const [notificationArgument] = theSpy.mock.calls[0].arguments;

			assert.deepStrictEqual((notificationArgument as any).meta, meta);

			theSpy.mock.restore();
		});

		it('should forward the meta of a request', () => {
			const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			// The response never arrives here, so we only assert on what was enqueued.
			void Messenger.sendRequest({ method: 'test', params: [], meta });

			const [requestArgument] = theSpy.mock.calls[0].arguments;

			assert.deepStrictEqual((requestArgument as any).meta, meta);

			theSpy.mock.restore();
		});

		it('should leave meta absent when the descriptor omits it', async () => {
			const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			await Messenger.successResponse({ id: 'test', result: 'test' }, context);

			const [responseArgument] = theSpy.mock.calls[0].arguments;

			assert.strictEqual('meta' in (responseArgument as any), false);

			theSpy.mock.restore();
		});
	});

	// A request that never settles fails the suite instead of hanging the run
	describe('sendRequest', { timeout: 5_000 }, () => {
		const DEFAULT_TIMEOUT_MS = 30_000;

		const sentRequestId = (spy: { mock: { calls: { arguments: unknown[] }[] } }) => (spy.mock.calls[0].arguments[0] as { id: string }).id;

		const listenersFor = (id: string) => Messenger.RPCResponseObserver.listenerCount(`response:${id}`);

		beforeEach(() => {
			mock.timers.enable({ apis: ['setTimeout'] });
		});

		afterEach(() => {
			mock.timers.reset();
			mock.restoreAll();
			Messenger.setRequestTimeout(DEFAULT_TIMEOUT_MS);
		});

		it('should resolve with the response and stop listening for it', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			const promise = Messenger.sendRequest({ method: 'test', params: [] });
			const id = sentRequestId(sendSpy);
			const detail = { jsonrpc: '2.0', id, result: 'value' };

			Messenger.RPCResponseObserver.emit(`response:${id}`, { detail });

			assert.deepStrictEqual(await promise, detail);
			assert.strictEqual(listenersFor(id), 0);
		});

		it('should reject with the error of an error response', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			const promise = Messenger.sendRequest({ method: 'test', params: [] });
			const id = sentRequestId(sendSpy);

			Messenger.RPCResponseObserver.emit(`response:${id}`, { error: new Error('bridge failed') });

			await assert.rejects(promise, { message: 'bridge failed' });
			assert.strictEqual(listenersFor(id), 0);
		});

		it('should reject and stop listening when no response arrives in time', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			const promise = Messenger.sendRequest({ method: 'test', params: [] });
			const id = sentRequestId(sendSpy);
			await Promise.resolve();

			mock.timers.tick(DEFAULT_TIMEOUT_MS);

			await assert.rejects(promise, { message: `Request "${id}" for method "test" timed out after ${DEFAULT_TIMEOUT_MS}ms` });
			assert.strictEqual(listenersFor(id), 0);
		});

		it('should not time out before the configured timeout', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());
			Messenger.setRequestTimeout(60_000);

			const promise = Messenger.sendRequest({ method: 'test', params: [] });
			const id = sentRequestId(sendSpy);
			await Promise.resolve();

			mock.timers.tick(DEFAULT_TIMEOUT_MS);
			assert.strictEqual(listenersFor(id), 1);

			mock.timers.tick(60_000 - DEFAULT_TIMEOUT_MS);

			await assert.rejects(promise, { message: /timed out after 60000ms/ });
		});

		it('should ignore a timeout that is not a non-negative number', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());
			Messenger.setRequestTimeout(-1);
			Messenger.setRequestTimeout(Number.NaN);

			const promise = Messenger.sendRequest({ method: 'test', params: [] });
			sentRequestId(sendSpy);
			await Promise.resolve();

			mock.timers.tick(DEFAULT_TIMEOUT_MS);

			await assert.rejects(promise, { message: new RegExp(`timed out after ${DEFAULT_TIMEOUT_MS}ms`) });
		});

		it('should ignore a response that arrives after the timeout', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			const promise = Messenger.sendRequest({ method: 'test', params: [] });
			const id = sentRequestId(sendSpy);
			await Promise.resolve();

			mock.timers.tick(DEFAULT_TIMEOUT_MS);
			await assert.rejects(promise);

			assert.strictEqual(Messenger.RPCResponseObserver.emit(`response:${id}`, { detail: { jsonrpc: '2.0', id, result: 'late' } }), false);
		});

		it('should stop listening and reject when the request cannot be sent', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.reject(new Error('channel closed')));

			const promise = Messenger.sendRequest({ method: 'test', params: [] });
			const id = sentRequestId(sendSpy);

			await assert.rejects(promise, { message: 'channel closed' });
			assert.strictEqual(listenersFor(id), 0);
		});
	});
});
