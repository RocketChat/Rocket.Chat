import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const findOneById = sinon.stub();
const updateValueById = sinon.stub();
const notifyOnSettingChangedById = sinon.stub();
const callbacksAdd = sinon.stub();
const callbacksRemove = sinon.stub();
const afterLeaveAdd = sinon.stub();
const afterLeaveRemove = sinon.stub();
const afterLogoutAdd = sinon.stub();
const afterLogoutRemove = sinon.stub();

const serverRegister = sinon.stub();
const serverDisconnect = sinon.stub();
const serverOn = sinon.stub();
const serverEmit = sinon.stub();
const loggerError = sinon.stub();

class FakeServer {
	register = serverRegister;

	disconnect = serverDisconnect;

	on = serverOn;

	emit = serverEmit;
}

let Bridge: typeof import('./index').default;

describe('IRC Bridge', () => {
	let clock: sinon.SinonFakeTimers;

	before(async () => {
		mockModel('Settings', { findOneById, updateValueById });
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					info = sinon.stub();

					error = loggerError;

					section = () => ({ info: sinon.stub() });
				},
			},
		});
		mock.module('./localHandlers', { exports: {} });
		mock.module('./peerHandlers', { exports: {} });
		mock.module('../../../lib/callbacks', {
			exports: {
				callbacks: {
					add: callbacksAdd,
					remove: callbacksRemove,
					priority: { LOW: 'low' },
				},
			},
		});
		mock.module('../../../lib/callbacks/afterLeaveRoomCallback', {
			exports: {
				afterLeaveRoomCallback: {
					add: afterLeaveAdd,
					remove: afterLeaveRemove,
				},
			},
		});
		mock.module('../../../lib/callbacks/afterLogoutCleanUpCallback', {
			exports: {
				afterLogoutCleanUpCallback: {
					add: afterLogoutAdd,
					remove: afterLogoutRemove,
				},
			},
		});
		mock.module('../../../lib/notifyListener', {
			exports: { notifyOnSettingChangedById },
		});
		mock.module('../../../settings/lib/auditedSettingUpdates', {
			exports: {
				updateAuditedBySystem:
					() =>
					(fn: (...args: any[]) => unknown, ...args: any[]) =>
						fn(...args),
			},
		});
		mock.module('../servers', {
			exports: { RFC2813: FakeServer },
		});

		({ default: Bridge } = await import('./index'));
	});

	after(() => mock.restoreAll());

	const createBridge = () =>
		new Bridge({
			server: {
				protocol: 'RFC2813',
				host: 'localhost',
				port: 6667,
				name: 'irc.rocket.chat',
			},
		});

	beforeEach(() => {
		clock = sinon.useFakeTimers({
			now: 1_000_000,
			toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
		});
		sinon.resetHistory();
		findOneById.resolves(null);
		updateValueById.resolves({ modifiedCount: 0, upsertedCount: 0 });
	});

	afterEach(() => {
		clock.restore();
	});

	it('stops and removes the bridge when IRC_Bridge_Reset_Time is newer than initTime', async () => {
		const bridge = createBridge();
		await bridge.init();

		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: new Date(Date.now() + 500) });

		await bridge.runQueue();

		expect(findOneById.calledWithExactly('IRC_Bridge_Reset_Time')).to.be.true;
		expect(serverDisconnect.calledOnce).to.be.true;
		expect(bridge.server).to.be.null;
		expect(bridge.removed).to.be.true;
		expect(callbacksRemove.callCount).to.equal(6);
		expect(afterLeaveRemove.calledOnceWithExactly('irc-on-leave-room')).to.be.true;
		expect(afterLogoutRemove.calledOnceWithExactly('irc-on-logout')).to.be.true;

		// No further queue ticks should run after removal
		findOneById.resetHistory();
		await clock.tickAsync(5_000);
		expect(findOneById.called).to.be.false;
	});

	it('throttles IRC_Bridge_Reset_Time lookups across queue ticks and stops once reset occurs', async () => {
		const bridge = createBridge();
		await bridge.init();

		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: new Date(Date.now() - 1000) });

		await bridge.runQueue();
		expect(findOneById.withArgs('IRC_Bridge_Reset_Time').callCount).to.equal(1);
		expect(serverDisconnect.called).to.be.false;

		// Within the 1s throttle window, queue ticks should not query Settings again
		await clock.tickAsync(500);
		expect(findOneById.withArgs('IRC_Bridge_Reset_Time').callCount).to.equal(1);

		// Once a reset happens and the throttle interval elapses, the next tick stops the bridge
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: new Date(Date.now() + 100) });
		await clock.tickAsync(500);

		expect(findOneById.withArgs('IRC_Bridge_Reset_Time').callCount).to.equal(2);
		expect(serverDisconnect.calledOnce).to.be.true;
		expect(bridge.removed).to.be.true;
	});

	it('allows stop() to be called safely after remove()', async () => {
		const bridge = createBridge();
		await bridge.init();

		bridge.remove();
		expect(() => bridge.stop()).to.not.throw();
		expect(serverDisconnect.called).to.be.false;
	});

	it('keeps running runQueue if IRC_Bridge_Reset_Time lookup throws transiently', async () => {
		const bridge = createBridge();
		await bridge.init();

		findOneById.withArgs('IRC_Bridge_Reset_Time').rejects(new Error('transient db error'));
		await bridge.runQueue();

		expect(bridge.removed).to.be.false;
		expect(serverDisconnect.called).to.be.false;

		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: new Date(Date.now() + 500) });
		await clock.tickAsync(1_000);

		expect(serverDisconnect.calledOnce).to.be.true;
		expect(bridge.removed).to.be.true;
	});

	it('aborts init() without registering if removed while awaiting Last_Ping', async () => {
		let resolveLastPing!: (value: unknown) => void;
		findOneById.withArgs('IRC_Bridge_Last_Ping').returns(
			new Promise((resolve) => {
				resolveLastPing = resolve;
			}),
		);

		const bridge = createBridge();
		const initializing = bridge.init();

		bridge.remove();
		resolveLastPing(null);
		await initializing;

		expect(serverRegister.called).to.be.false;
		expect(updateValueById.called).to.be.false;
	});

	it('awaits in-flight Last_Ping updates and skips notifying after remove()', async () => {
		let resolveUpdate!: (value: { modifiedCount: number; upsertedCount: number }) => void;
		updateValueById.returns(
			new Promise((resolve) => {
				resolveUpdate = resolve;
			}),
		);

		const bridge = createBridge();
		await bridge.init();

		bridge.remove();
		const pending = bridge.waitForPendingUpdates();
		resolveUpdate({ modifiedCount: 1, upsertedCount: 0 });
		await pending;

		expect(notifyOnSettingChangedById.called).to.be.false;
	});

	it('catches and logs in-flight Last_Ping errors without rejecting waitForPendingUpdates()', async () => {
		let rejectUpdate!: (err: Error) => void;
		updateValueById.returns(
			new Promise((_, reject) => {
				rejectUpdate = reject;
			}),
		);

		const bridge = createBridge();
		await bridge.init();

		bridge.remove();
		const pending = bridge.waitForPendingUpdates();
		const dbError = new Error('ping write failed');
		rejectUpdate(dbError);
		await pending;

		expect(loggerError.calledOnceWithExactly({ msg: 'Failed to update IRC_Bridge_Last_Ping', err: dbError })).to.be.true;
		expect(notifyOnSettingChangedById.called).to.be.false;
		await bridge.waitForPendingUpdates();
	});

	it('skips starting an overlapping Last_Ping write while one is already in flight', async () => {
		let resolveFirstUpdate!: (value: { modifiedCount: number; upsertedCount: number }) => void;
		updateValueById.onFirstCall().returns(
			new Promise((resolve) => {
				resolveFirstUpdate = resolve;
			}),
		);

		const bridge = createBridge();
		await bridge.init();
		expect(updateValueById.callCount).to.equal(1);

		await clock.tickAsync(10_000);
		await bridge.init();
		expect(updateValueById.callCount).to.equal(1);

		let drained = false;
		const waiting = bridge.waitForPendingUpdates().then(() => {
			drained = true;
		});
		await new Promise((resolve) => setImmediate(resolve));
		expect(drained).to.be.false;

		resolveFirstUpdate({ modifiedCount: 1, upsertedCount: 0 });
		await waiting;
		expect(drained).to.be.true;
	});

	it('admits a replacement after a reset even if the old instance pinged during its shutdown window', async () => {
		const resetTime = new Date(Date.now() - 200);
		const staleHeartbeat = new Date(resetTime.getTime() + 100);
		findOneById.withArgs('IRC_Bridge_Last_Ping').resolves({ _id: 'IRC_Bridge_Last_Ping', value: staleHeartbeat });
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: resetTime });

		const bridge = createBridge();
		const initializing = bridge.init();

		await clock.tickAsync(800);
		await initializing;

		expect(bridge.removed).to.be.false;
		expect(serverRegister.calledOnce).to.be.true;
	});

	it('rejects connection when a recent Last_Ping is from an active post-reset bridge', async () => {
		const resetTime = new Date(Date.now() - 5_000);
		const activeHeartbeat = new Date(resetTime.getTime() + 2_000);
		findOneById.withArgs('IRC_Bridge_Last_Ping').resolves({ _id: 'IRC_Bridge_Last_Ping', value: activeHeartbeat });
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: resetTime });

		const bridge = createBridge();
		await bridge.init();

		expect(bridge.removed).to.be.true;
		expect(serverRegister.called).to.be.false;
	});
});
