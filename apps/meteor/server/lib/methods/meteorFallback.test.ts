import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import sinon from 'sinon';

describe('Meteor method fallback', () => {
	const callAsync = sinon.stub().resolves('result');
	const withValue = sinon.stub().callsFake((_invocation: unknown, run: () => unknown) => run());
	const createMeteorInvocation = sinon.stub().returns({ applyInvocation: (run: () => unknown) => run() });
	const setUnregisteredMethodCall = sinon.stub();
	const connection = { id: 'c1', close: () => undefined, clientAddress: '127.0.0.1', httpHeaders: {} };
	let call: (context: object, name: string, params: unknown[]) => Promise<unknown>;

	before(async () => {
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: { callAsync } } });
		mock.module(require.resolve('meteor/ddp'), { exports: { DDP: { _CurrentInvocation: { withValue } } } });
		mock.module(require.resolve('meteor/ddp-common'), { exports: { DDPCommon: { MethodInvocation: class {} } } });
		mock.module('../utils/createMeteorInvocation', { exports: { createMeteorInvocation } });
		mock.module('./invokeMethod', { exports: { setUnregisteredMethodCall } });
		await import('./meteorFallback');
		call = setUnregisteredMethodCall.lastCall.args[0];
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		callAsync.resetHistory();
		withValue.resetHistory();
		createMeteorInvocation.resetHistory();
	});

	it('runs the method on the caller connection, with their login token', async () => {
		assert.equal(await call({ userId: 'alice', token: 't', connection }, 'login', [{}]), 'result');
		assert.deepEqual(createMeteorInvocation.lastCall.args, [connection, 'alice', 't']);
		assert.deepEqual(callAsync.lastCall.args, ['login', {}]);
	});

	it('runs a call with a user and no connection as that user', async () => {
		await call({ userId: 'alice', connection: null }, 'login', []);
		assert.equal(withValue.callCount, 1);
		assert.equal(createMeteorInvocation.callCount, 0);
	});

	it('runs a call without a user or connection outside any invocation', async () => {
		await call({ connection: null }, 'login', []);
		assert.equal(withValue.callCount, 0);
		assert.equal(createMeteorInvocation.callCount, 0);
	});
});
