import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import sinon from 'sinon';

describe('invokeMethod', () => {
	const end = sinon.stub();
	const metric = { startTimer: () => end };
	const connection = { id: 'c1', close: () => undefined, clientAddress: '127.0.0.1', httpHeaders: {} };
	const echo = sinon.stub().callsFake(async (value: unknown) => value);
	let module: typeof import('./invokeMethod');

	before(async () => {
		mock.module('@rocket.chat/tracing', { exports: { tracerActiveSpan: (_name: string, _options: unknown, run: () => unknown) => run() } });
		mock.module('@rocket.chat/instance-status', { exports: { InstanceStatus: { id: () => 'test' } } });
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					method = sinon.stub();
				},
			},
		});
		mock.module('../../settings', { exports: { settings: { watch: sinon.stub() } } });
		mock.module('../metrics', { exports: { metrics: { meteorMethods: metric, meteorMethodsSeconds: metric } } });
		module = await import('./invokeMethod');
		module.registerMethods({ echo } as never);
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		end.resetHistory();
		echo.resetHistory();
	});

	it('runs a registered method as the caller and times it', async () => {
		assert.equal(await module.invokeMethod({ userId: 'alice', token: 't', connection }, 'echo', ['hi']), 'hi');
		assert.deepEqual(echo.lastCall.thisValue, { userId: 'alice', connection });
		assert.equal(end.callCount, 2);
	});

	it('refuses an unknown method until something runs them', async () => {
		await assert.rejects(module.invokeMethod({ connection: null }, 'missing', []), /Method 'missing' not found/);
	});

	it('hands any other method to the call that runs them, untimed', async () => {
		const call = sinon.stub().resolves('elsewhere');
		module.setUnregisteredMethodCall(call);
		const context = { userId: 'alice', connection };
		assert.equal(await module.invokeMethod(context, 'login', [{}]), 'elsewhere');
		assert.deepEqual(call.lastCall.args, [context, 'login', [{}]]);
		assert.equal(end.callCount, 0);
	});

	it('refuses a method registered twice', () => {
		assert.throws(() => module.registerMethods({ echo } as never), /already defined/);
	});
});
