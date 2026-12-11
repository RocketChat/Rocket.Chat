import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import sinon from 'sinon';

describe('Meteor method and publication tracing', () => {
	const registerMethod = sinon.stub();
	const registerPublication = sinon.stub();
	const meteor = { methods: registerMethod, publish: registerPublication, userId: () => null };
	const end = sinon.stub();
	const metric = { startTimer: () => end };
	before(async () => {
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: meteor } });
		mock.module('@rocket.chat/tracing', { exports: { tracerActiveSpan: (_name: string, _options: unknown, run: () => unknown) => run() } });
		mock.module('@rocket.chat/instance-status', { exports: { InstanceStatus: { id: () => 'test' } } });
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					method = sinon.stub();

					subscription = sinon.stub();
				},
			},
		});
		mock.module('../settings', { exports: { settings: { watch: sinon.stub() } } });
		mock.module('./metrics', {
			exports: {
				metrics: { meteorMethods: metric, meteorMethodsSeconds: metric, meteorSubscriptions: metric, meteorSubscriptionsSeconds: metric },
			},
		});
		await import('./debug');
	});
	after(() => mock.restoreAll());
	it('preserves method arguments, context, and the returned promise result', async () => {
		const context = { userId: 'alice', connection: null };
		meteor.methods({
			echo(this: typeof context, msg: string) {
				return Promise.resolve(`${this.userId}:${msg}`);
			},
		});
		assert.equal(await registerMethod.lastCall.args[0].echo.call(context, 'hello'), 'alice:hello');
		assert.equal(end.callCount, 2);
	});
	it('forwards the publication and completes both timers when it becomes ready', () => {
		end.resetHistory();
		const ready = sinon.stub();
		const ctx = { connection: null, userId: null, ready };
		meteor.publish(null, function (this: typeof ctx, value: string) {
			assert.equal(end.callCount, 0);
			this.ready();
			return value;
		});
		assert.equal(registerPublication.lastCall.args[1].call(ctx, 'published'), 'published');
		assert.equal(ready.callCount, 1);
		assert.equal(end.callCount, 2);
	});
});
