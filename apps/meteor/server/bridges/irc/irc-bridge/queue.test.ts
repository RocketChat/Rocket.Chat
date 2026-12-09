import assert from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import sinon from 'sinon';

describe('IRC command queue', () => {
	const callbacks = { add: sinon.stub(), remove: sinon.stub(), priority: { LOW: 0 } };
	const receive = sinon.stub();
	const findSetting = sinon.stub();
	const disconnect = sinon.stub();
	let Bridge: typeof import('.').default;
	before(async () => {
		mockModel('Settings', { findOneById: findSetting });
		mock.module('./localHandlers', { exports: { onSaveMessage: receive } });
		mock.module('./peerHandlers', { exports: {} });
		mock.module('../../../lib/callbacks', { exports: { callbacks } });
		mock.module('../../../lib/callbacks/afterLeaveRoomCallback', { exports: { afterLeaveRoomCallback: callbacks } });
		mock.module('../../../lib/callbacks/afterLogoutCleanUpCallback', { exports: { afterLogoutCleanUpCallback: callbacks } });
		mock.module('../../../lib/notifyListener', { exports: { notifyOnSettingChangedById: sinon.stub() } });
		mock.module('../../../settings/lib/auditedSettingUpdates', {
			exports: { updateAuditedBySystem: () => async () => ({ modifiedCount: 0, upsertedCount: 0 }) },
		});
		mock.module('../servers', {
			exports: {
				RFC2813: class {
					on = sinon.stub();

					register = sinon.stub();

					disconnect = disconnect;
				},
			},
		});
		({ default: Bridge } = await import('.'));
	});
	it('processes saved messages in order and stops before the next message after a reset', async (t) => {
		t.mock.timers.enable({ apis: ['setTimeout'] });
		const bridge = new Bridge({
			server: { protocol: 'RFC2813', name: 'chat.test', host: 'localhost', port: 6667, description: 'test' },
			passwords: { local: 'test' },
		});
		findSetting.resolves(null);
		await bridge.init();
		const save = callbacks.add.getCalls().find((call) => call.args[0] === 'afterSaveMessage')?.args[1];
		const room = { _id: 'room' };
		save('first', { room });
		save('second', { room });
		save('after reset', { room });
		await bridge.runQueue();
		await bridge.runQueue();
		assert.deepEqual(receive.args, [
			['first', room],
			['second', room],
		]);
		findSetting.resolves({ value: new Date(Date.now() + 1000) });
		await bridge.runQueue();
		assert.equal(disconnect.callCount, 1);
		assert.equal(receive.callCount, 2);
	});
});
