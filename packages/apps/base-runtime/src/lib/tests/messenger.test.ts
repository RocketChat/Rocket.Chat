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

		let setTimeoutSpy: ReturnType<typeof mock.method>;
		let clearTimeoutSpy: ReturnType<typeof mock.method>;

		// Whether the request's timer was cleared, rather than left to fire
		const timerCleared = () => {
			const timer = setTimeoutSpy.mock.calls[0].result;
			return clearTimeoutSpy.mock.calls.some((call) => call.arguments[0] === timer);
		};

		beforeEach(() => {
			mock.timers.enable({ apis: ['setTimeout'] });
			setTimeoutSpy = mock.method(globalThis, 'setTimeout');
			clearTimeoutSpy = mock.method(globalThis, 'clearTimeout');
		});

		afterEach(() => {
			// The spies wrap the fake timers, so they go first
			mock.restoreAll();
			mock.timers.reset();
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
			assert.ok(timerCleared());
		});

		it('should reject with the error of an error response', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			const promise = Messenger.sendRequest({ method: 'test', params: [] });
			const id = sentRequestId(sendSpy);

			Messenger.RPCResponseObserver.emit(`response:${id}`, { error: new Error('bridge failed') });

			await assert.rejects(promise, { message: 'bridge failed' });
			assert.strictEqual(listenersFor(id), 0);
			assert.ok(timerCleared());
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

		it('should ignore a timeout that setTimeout would not honor', async () => {
			mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			// `Number('')` is what an empty --requestTimeout argument parses to
			for (const timeout of [0, 0.5, -1, Number.NaN, Number.POSITIVE_INFINITY, 2_147_483_648, Number('')]) {
				Messenger.setRequestTimeout(timeout);

				const rejection = assert.rejects(Messenger.sendRequest({ method: 'test', params: [] }), {
					message: new RegExp(`timed out after ${DEFAULT_TIMEOUT_MS}ms`),
				});
				mock.timers.tick(DEFAULT_TIMEOUT_MS);

				await rejection;
			}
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
			assert.ok(timerCleared());
		});

		it('should stop listening and reject when sending throws', async () => {
			let id = '';
			mock.method(Messenger.ipcChannel, 'send', (request: { id: string }) => {
				id = request.id;
				throw new Error('not cloneable');
			});

			await assert.rejects(Messenger.sendRequest({ method: 'test', params: [] }), { message: 'not cloneable' });
			assert.strictEqual(listenersFor(id), 0);
			assert.ok(timerCleared());
		});

		describe('while the send is still pending', () => {
			let unhandled: unknown[];
			const onUnhandled = (reason: unknown) => unhandled.push(reason);
			const nextMacrotask = () => new Promise((resolve) => setImmediate(resolve));

			let rejectSend: (error: Error) => void;

			beforeEach(() => {
				unhandled = [];
				process.on('unhandledRejection', onUnhandled);
			});

			afterEach(() => {
				process.off('unhandledRejection', onUnhandled);
			});

			const sendNeverCompletes = () =>
				mock.method(
					Messenger.ipcChannel,
					'send',
					() =>
						new Promise<void>((_resolve, reject) => {
							rejectSend = reject;
						}),
				);

			it('should time out', async () => {
				const sendSpy = sendNeverCompletes();

				const promise = Messenger.sendRequest({ method: 'test', params: [] });
				const id = sentRequestId(sendSpy);
				const rejection = assert.rejects(promise, { message: /timed out after 30000ms/ });

				mock.timers.tick(DEFAULT_TIMEOUT_MS);

				await rejection;
				assert.strictEqual(listenersFor(id), 0);

				await nextMacrotask();
				assert.deepStrictEqual(unhandled, []);
			});

			it('should keep the timeout error when the send fails afterwards', async () => {
				sendNeverCompletes();

				const promise = Messenger.sendRequest({ method: 'test', params: [] });
				const rejection = assert.rejects(promise, { message: /timed out after 30000ms/ });

				mock.timers.tick(DEFAULT_TIMEOUT_MS);
				rejectSend(new Error('channel closed'));

				await rejection;
				await nextMacrotask();
				assert.deepStrictEqual(unhandled, []);
			});

			it('should resolve with a response and ignore a send failure that follows it', async () => {
				const sendSpy = sendNeverCompletes();

				const promise = Messenger.sendRequest({ method: 'test', params: [] });
				const id = sentRequestId(sendSpy);
				const detail = { jsonrpc: '2.0', id, result: 'value' };

				Messenger.RPCResponseObserver.emit(`response:${id}`, { detail });
				rejectSend(new Error('channel closed'));

				assert.deepStrictEqual(await promise, detail);
				assert.strictEqual(listenersFor(id), 0);
				assert.ok(timerCleared());

				await nextMacrotask();
				assert.deepStrictEqual(unhandled, []);
			});

			it('should reject with the error of an error response', async () => {
				const sendSpy = sendNeverCompletes();

				const promise = Messenger.sendRequest({ method: 'test', params: [] });
				const id = sentRequestId(sendSpy);

				Messenger.RPCResponseObserver.emit(`response:${id}`, { error: new Error('bridge failed') });

				await assert.rejects(promise, { message: 'bridge failed' });
				assert.strictEqual(listenersFor(id), 0);
				assert.ok(timerCleared());
			});
		});

		it('should time out each request on its own schedule', async () => {
			const sendSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			const first = Messenger.sendRequest({ method: 'first', params: [] });
			const firstRejection = assert.rejects(first, { message: /"first" timed out/ });
			mock.timers.tick(10_000);

			const second = Messenger.sendRequest({ method: 'second', params: [] });
			const [firstId, secondId] = sendSpy.mock.calls.map((call) => (call.arguments[0] as { id: string }).id);
			mock.timers.tick(DEFAULT_TIMEOUT_MS - 10_000);

			await firstRejection;
			assert.strictEqual(listenersFor(firstId), 0);
			assert.strictEqual(listenersFor(secondId), 1);

			const detail = { jsonrpc: '2.0', id: secondId, result: 'value' };
			Messenger.RPCResponseObserver.emit(`response:${secondId}`, { detail });

			assert.deepStrictEqual(await second, detail);
		});

		it('should accept any timeout that setTimeout honors', async () => {
			mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			for (const timeout of [1, 1500.5, 2_147_483_647]) {
				Messenger.setRequestTimeout(timeout);

				const rejection = assert.rejects(Messenger.sendRequest({ method: 'test', params: [] }), {
					message: new RegExp(`timed out after ${timeout}ms`),
				});
				mock.timers.tick(timeout);

				await rejection;
			}
		});
	});
});
