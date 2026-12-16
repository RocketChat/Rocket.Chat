import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const findOneByIdMock = sandbox.stub();
const callbacksRemoveMock = sandbox.stub();
const registerMock = sandbox.stub();
const disconnectMock = sandbox.stub();

let Bridge: typeof import('.').default;

const createBridge = (initTime: Date) => {
	const bridge = new Bridge({
		server: { protocol: 'RFC2813', name: 'chat.test', host: 'localhost', port: 6667, description: 'test' },
		passwords: { local: 'test' },
	});
	bridge.initTime = initTime;
	return bridge;
};

describe('IRC Bridge', () => {
	before(async () => {
		const callbacks = { add: sandbox.stub(), remove: callbacksRemoveMock, priority: { LOW: 1 } };
		mockModel('Settings', { findOneById: findOneByIdMock });
		mock.module('./localHandlers', { exports: {} });
		mock.module('./peerHandlers', { exports: {} });
		mock.module('../../../lib/callbacks', { exports: { callbacks } });
		mock.module('../../../lib/callbacks/afterLeaveRoomCallback', {
			exports: { afterLeaveRoomCallback: { add: sandbox.stub(), remove: sandbox.stub() } },
		});
		mock.module('../../../lib/callbacks/afterLogoutCleanUpCallback', {
			exports: { afterLogoutCleanUpCallback: { add: sandbox.stub(), remove: sandbox.stub() } },
		});
		mock.module('../../../lib/notifyListener', { exports: { notifyOnSettingChangedById: sandbox.stub() } });
		mock.module('../../../settings/lib/auditedSettingUpdates', {
			exports: { updateAuditedBySystem: () => async () => ({ modifiedCount: 0, upsertedCount: 0 }) },
		});
		mock.module('../servers', {
			exports: {
				RFC2813: class {
					on = sandbox.stub();

					register = registerMock;

					disconnect = disconnectMock;
				},
			},
		});
		({ default: Bridge } = await import('.'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sandbox.resetHistory();
	});

	describe('init', () => {
		it('should not connect once removed during the last ping lookup', async () => {
			const bridge = createBridge(new Date());
			findOneByIdMock.reset();
			findOneByIdMock.withArgs('IRC_Bridge_Last_Ping').callsFake(async () => {
				bridge.remove();
				return null;
			});

			await bridge.init();

			expect(registerMock.called).to.be.false;
		});
	});

	describe('runQueue', () => {
		// A bridge that keeps running reschedules runQueue forever; fake timers keep that from holding the test process open.
		let clock: sinon.SinonFakeTimers;

		beforeEach(() => {
			clock = sinon.useFakeTimers({ toFake: ['setTimeout'] });
		});

		afterEach(() => {
			clock.restore();
		});

		it('should disconnect and remove itself when the connection was reset after it started', async () => {
			const bridge = createBridge(new Date('2026-01-01T00:00:00Z'));
			findOneByIdMock.withArgs('IRC_Bridge_Reset_Time').resolves({ _id: 'IRC_Bridge_Reset_Time', value: new Date('2026-01-01T00:01:00Z') });

			await bridge.runQueue();

			expect(disconnectMock.calledOnce).to.be.true;
			expect(bridge.server).to.be.null;
			expect(callbacksRemoveMock.calledWith('afterSaveMessage', 'irc-on-save-message')).to.be.true;
		});

		it('should keep processing the queue when the reset lookup fails', async () => {
			const bridge = createBridge(new Date());
			findOneByIdMock.reset();
			const lookup = findOneByIdMock.withArgs('IRC_Bridge_Reset_Time');
			lookup.resolves(null);
			lookup.onFirstCall().rejects(new Error('lookup failed'));

			await bridge.runQueue();
			await clock.tickAsync(bridge.queueTimeout);

			expect(lookup.calledTwice).to.be.true;
		});

		it('should not process a queued command once removed during the reset lookup', async () => {
			const bridge = createBridge(new Date());
			findOneByIdMock.reset();
			findOneByIdMock.withArgs('IRC_Bridge_Reset_Time').callsFake(async () => {
				bridge.remove();
				return null;
			});
			bridge.onMessageReceived('peer', 'PING');

			await bridge.runQueue();

			expect(bridge.queue.isEmpty()).to.be.false;
		});
	});

	describe('stop and remove', () => {
		// The bridge may already have removed itself after a reset when startIrcBridge stops it.
		it('should be safe to call again once the bridge was removed', () => {
			const bridge = createBridge(new Date());

			bridge.stop();
			bridge.remove();
			sandbox.resetHistory();

			expect(() => {
				bridge.stop();
				bridge.remove();
			}).not.to.throw();
			expect(disconnectMock.called).to.be.false;
			expect(callbacksRemoveMock.called).to.be.false;
		});
	});
});
