import * as assert from 'node:assert';
import { after, beforeEach, describe, it, mock } from 'node:test';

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

	it('should add the logs beside the data of an error response, without changing the data it received', async () => {
		const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());
		const data = { detail: 'kept' };

		context.context.logger.info('test');

		await Messenger.errorResponse({ id: 'test', error: { code: -32602, message: 'test', data } }, context);

		const [{ error }] = theSpy.mock.calls[0].arguments as any;

		assert.strictEqual(error.data.detail, 'kept');
		assert.ok(error.data.logs);
		assert.deepStrictEqual(data, { detail: 'kept' });

		theSpy.mock.restore();
	});

	it('should add no logs to the error response of a request that logged nothing', async () => {
		const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

		await Messenger.errorResponse({ id: 'test', error: { code: -32000, message: 'test', data: { name: 'Error' } } }, context);

		const [{ error }] = theSpy.mock.calls[0].arguments as any;

		assert.deepStrictEqual(error.data, { name: 'Error' });
		assert.strictEqual('logs' in error.data, false);

		theSpy.mock.restore();
	});

	it('should not accept a code outside the set of error codes', async () => {
		const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

		// @ts-expect-error 1000 is not an ErrorCode
		await Messenger.errorResponse({ id: 'test', error: { code: 1000, message: 'test' } }, context);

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

	describe('log', () => {
		it('should send an array of params as the params of a runtime.log notification', () => {
			const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			Messenger.log(['a line', 2]);

			assert.deepStrictEqual(theSpy.mock.calls[0].arguments[0], {
				jsonrpc: '2.0',
				method: 'runtime.log',
				params: { params: ['a line', 2] },
			});

			theSpy.mock.restore();
		});

		it('should wrap an object of params in an array', () => {
			const theSpy = mock.method(Messenger.ipcChannel, 'send', () => Promise.resolve());

			Messenger.log({ key: 'value' });

			assert.deepStrictEqual(theSpy.mock.calls[0].arguments[0], {
				jsonrpc: '2.0',
				method: 'runtime.log',
				params: { params: [{ key: 'value' }] },
			});

			theSpy.mock.restore();
		});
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
});
