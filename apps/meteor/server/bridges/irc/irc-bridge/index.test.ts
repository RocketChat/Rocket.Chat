import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const findOneById = sinon.stub();
const updateOne = sinon.stub();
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
		mockModel('Settings', { findOneById, updateOne, updateValueById });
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
				description: 'Rocket.Chat IRC Bridge',
			},
			passwords: {
				local: 'password',
			},
		});

	beforeEach(() => {
		clock = sinon.useFakeTimers({
			now: 1_000_000,
			toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
		});
		sinon.reset();
		findOneById.resolves(null);
		updateOne.resolves({ modifiedCount: 0, upsertedCount: 0 });
		updateValueById.resolves({ modifiedCount: 0, upsertedCount: 0 });
	});

	afterEach(() => {
		clock.restore();
	});

	it('stops and removes the bridge when IRC_Bridge_Reset_Time is newer than initTime', async () => {
		const bridge = createBridge();
		await bridge.init();

		const resetTime = new Date(Date.now() + 500);
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: resetTime });

		await bridge.runQueue();

		expect(findOneById.calledWithExactly('IRC_Bridge_Reset_Time')).to.be.true;
		expect(serverDisconnect.calledOnce).to.be.true;
		expect(bridge.server).to.be.null;
		expect(bridge.removed).to.be.true;
		expect(updateValueById.calledWithExactly('IRC_Bridge_Reset_Ack', resetTime, { upsert: true })).to.be.true;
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

	it('admits a replacement after explicit shutdown ack and claim even with a recent Last_Ping', async () => {
		const resetTime = new Date(Date.now() - 200);
		const staleHeartbeat = new Date(resetTime.getTime() + 100);
		findOneById.withArgs('IRC_Bridge_Last_Ping').resolves({ _id: 'IRC_Bridge_Last_Ping', value: staleHeartbeat });
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: resetTime });
		findOneById.withArgs('IRC_Bridge_Reset_Ack').resolves(null);
		updateOne.resolves({ modifiedCount: 1, upsertedCount: 0 });

		const bridge = createBridge();
		const initializing = bridge.init({ resetTime });

		await clock.tickAsync(250);
		expect(serverRegister.called).to.be.false;

		findOneById.withArgs('IRC_Bridge_Reset_Ack').resolves({ _id: 'IRC_Bridge_Reset_Ack', value: resetTime });
		await clock.tickAsync(250);
		await initializing;

		expect(bridge.removed).to.be.false;
		expect(serverRegister.calledOnce).to.be.true;
	});

	it('rejects connection when an active replacement already claimed the reset or no ack arrives', async () => {
		const resetTime = new Date(Date.now() - 500);
		const activeHeartbeat = new Date(resetTime.getTime() + 100);
		findOneById.withArgs('IRC_Bridge_Last_Ping').resolves({ _id: 'IRC_Bridge_Last_Ping', value: activeHeartbeat });
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: resetTime });
		findOneById.withArgs('IRC_Bridge_Reset_Ack').resolves({ _id: 'IRC_Bridge_Reset_Ack', value: resetTime });
		updateOne.resolves({ modifiedCount: 0, upsertedCount: 0 });

		// A competing replacement that loses the claim is rejected
		const competingReplacement = createBridge();
		await competingReplacement.init({ resetTime });
		expect(competingReplacement.removed).to.be.true;
		expect(serverRegister.called).to.be.false;

		// A normal startup (no resetTime) is rejected when an active replacement is pinging
		const nonResetBridge = createBridge();
		await nonResetBridge.init();
		expect(nonResetBridge.removed).to.be.true;
		expect(serverRegister.called).to.be.false;
	});

	it('retries transient admission read/claim errors and removes candidate on terminal failure', async () => {
		const resetTime = new Date(Date.now() - 200);
		const staleHeartbeat = new Date(resetTime.getTime() + 100);
		findOneById.withArgs('IRC_Bridge_Last_Ping').resolves({ _id: 'IRC_Bridge_Last_Ping', value: staleHeartbeat });
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: resetTime });
		findOneById.withArgs('IRC_Bridge_Reset_Ack').resolves({ _id: 'IRC_Bridge_Reset_Ack', value: resetTime });
		updateOne.onFirstCall().rejects(new Error('transient claim error')).onSecondCall().resolves({ modifiedCount: 1, upsertedCount: 0 });

		const recoveredBridge = createBridge();
		const recovering = recoveredBridge.init({ resetTime });
		await clock.tickAsync(250);
		await recovering;

		expect(recoveredBridge.removed).to.be.false;
		expect(serverRegister.calledOnce).to.be.true;

		// Terminal failure removes candidate cleanly without throwing
		serverRegister.resetHistory();
		findOneById.withArgs('IRC_Bridge_Reset_Ack').rejects(new Error('persistent db error'));
		const failedBridge = createBridge();
		const failing = failedBridge.init({ resetTime });
		await clock.tickAsync(3_500);
		await failing;

		expect(failedBridge.removed).to.be.true;
		expect(serverRegister.called).to.be.false;
	});

	it('retries failed IRC_Bridge_Reset_Ack writes after removal', async () => {
		const bridge = createBridge();
		await bridge.init();

		const resetTime = new Date(Date.now() + 500);
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: resetTime });
		updateValueById
			.withArgs('IRC_Bridge_Reset_Ack', resetTime, { upsert: true })
			.onFirstCall()
			.rejects(new Error('transient ack failure'))
			.onSecondCall()
			.resolves({ modifiedCount: 1, upsertedCount: 0 });

		const running = bridge.runQueue();
		await clock.tickAsync(200);
		await running;

		expect(bridge.removed).to.be.true;
		expect(updateValueById.withArgs('IRC_Bridge_Reset_Ack', resetTime, { upsert: true }).callCount).to.equal(2);
	});

	it('claims reset ownership even when IRC_Bridge_Last_Ping is epoch and blocks competing or un-acked startups', async () => {
		const resetTime = new Date(Date.now() - 100);
		findOneById.withArgs('IRC_Bridge_Last_Ping').resolves({ _id: 'IRC_Bridge_Last_Ping', value: new Date(0) });
		findOneById.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: resetTime });
		findOneById.withArgs('IRC_Bridge_Reset_Claimed').resolves(null);
		updateOne.resolves({ modifiedCount: 1, upsertedCount: 0 });

		const winner = createBridge();
		await winner.init({ resetTime });
		expect(winner.removed).to.be.false;
		expect(serverRegister.calledOnce).to.be.true;

		// Once claimed, another candidate via epoch or duplicate-key race cannot register
		findOneById.withArgs('IRC_Bridge_Reset_Claimed').resolves({ _id: 'IRC_Bridge_Reset_Claimed', value: resetTime });
		const epochCompetitor = createBridge();
		await epochCompetitor.init({ resetTime });
		expect(epochCompetitor.removed).to.be.true;
		expect(serverRegister.calledOnce).to.be.true;

		// Concurrent duplicate-key race on upsert is treated as claim loss, not retried as transient error
		findOneById.withArgs('IRC_Bridge_Reset_Claimed').resolves(null);
		updateOne.rejects(Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }));
		const dupKeyCompetitor = createBridge();
		await dupKeyCompetitor.init({ resetTime });
		expect(dupKeyCompetitor.removed).to.be.true;
		expect(serverRegister.calledOnce).to.be.true;

		// A normal startup (no resetTime) during the active reset epoch is also rejected
		findOneById.withArgs('IRC_Bridge_Reset_Claimed').resolves({ _id: 'IRC_Bridge_Reset_Claimed', value: resetTime });
		const normalCompetitor = createBridge();
		await normalCompetitor.init();
		expect(normalCompetitor.removed).to.be.true;
		expect(serverRegister.calledOnce).to.be.true;
	});
});
