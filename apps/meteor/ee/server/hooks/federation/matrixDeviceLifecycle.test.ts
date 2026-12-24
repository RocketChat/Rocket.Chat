import { after, before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import client from 'prom-client';
import sinon from 'sinon';

import { matrixDeviceId } from '../../../../server/lib/messages/matrixDeviceId';

describe('Matrix login change observer', () => {
	const mxid = '@alice:rc.test';
	const device = matrixDeviceId('a');
	const retire = sinon.stub();
	const add = sinon.stub();
	const remove = sinon.stub();
	const findByUsernames = sinon.stub();
	const watchLoginChanges = sinon.stub();
	const configureSDK = sinon.stub();
	const getDeliveryStats = sinon.stub();
	let enabled = true;
	let configure: () => Promise<void>;

	before(async () => {
		mockModel('Settings', { getValueById: async () => 90 });
		mockModel('Users', { watchLoginChanges, findOneById: async () => ({ username: 'alice' }), findByUsernames });
		mock.module('@rocket.chat/cron', { exports: { cronJobs: { add, remove } } });
		mock.module('@rocket.chat/license', { exports: { License: { hasModule: () => true } } });
		mock.module('@rocket.chat/core-services', { exports: { api: { registerService: sinon.stub() } } });
		mock.module('@rocket.chat/instance-status', { exports: { InstanceStatus: { id: () => 'server' } } });
		mock.module('../../api/federation', { exports: { registerFederationRoutes: sinon.stub() } });
		mock.module('../../api/matrixDeliveryAdmin', { exports: {} });
		mock.module('../../lib/federation/matrixLocalCommit', {
			exports: { commitLocalMatrixMessage: sinon.stub(), configureMatrixLocalRecovery: sinon.stub() },
		});
		mock.module('../../../../server/lib/i18n', { exports: {} });
		mock.module('../../../../server/lib/utils/slashCommand', { exports: { slashCommands: { add: sinon.stub() } } });
		mock.module('../../../../server/settings', {
			exports: {
				settings: {
					get: (key: string) => key === 'Federation_Service_Enabled' && enabled,
					watchMultiple: (_keys: string[], callback: typeof configure) => {
						configure = callback;
					},
				},
			},
		});
		mock.module('@rocket.chat/federation-matrix', {
			exports: {
				FederationMatrix: class {},
				setupFederationMatrix: sinon.stub(),
				configureFederationMatrixSettings: configureSDK,
				disableFederationMatrixRTC: sinon.stub(),
				federationSDK: {
					getConfig: () => 'rc.test',
					getDeliveryStats,
					e2ee: {
						retire,
						async *localDevices() {
							yield { userId: mxid, deviceIds: [device] };
						},
					},
				},
			},
		});
		// The observer must bind to the isolated SDK and scheduler above.
		const { startFederationService } = await import('../../startup/federation');
		await startFederationService();
	});

	after(() => mock.restoreAll());

	it('retires after a database invalidation, closes on disable and reconciles missed changes on restart', async () => {
		const invalidation = Promise.withResolvers<void>();
		const closed = Promise.withResolvers<void>();
		const retired = Promise.withResolvers<void>();
		const close = sinon.stub().callsFake(() => closed.resolve());
		watchLoginChanges.returns({
			close,
			async *[Symbol.asyncIterator]() {
				await invalidation.promise;
				yield { operationType: 'update', documentKey: { _id: 'alice-id' }, updateDescription: {} };
				await closed.promise;
			},
		});
		retire.resolves();
		const valid = { username: 'alice', active: true, services: { resume: { loginTokens: [{ hashedToken: 'a', when: new Date() }] } } };
		findByUsernames.returns({ toArray: async () => [valid] });
		findByUsernames.onFirstCall().returns({ toArray: async () => [] });
		await configure();
		sinon.assert.calledOnceWithExactly(retire, mxid, device);
		retire.resetHistory();
		await configure();
		sinon.assert.notCalled(retire);
		sinon.assert.calledOnce(watchLoginChanges);
		findByUsernames.returns({ toArray: async () => [] });
		retire.callsFake(() => retired.resolve());
		invalidation.resolve();
		await retired.promise;
		sinon.assert.calledOnceWithExactly(retire, mxid, device);
		enabled = false;
		await configure();
		sinon.assert.calledOnce(close);
		const periodic = add.firstCall.args[2];
		await periodic();
		sinon.assert.calledOnce(retire);

		const idle = Promise.withResolvers<void>();
		watchLoginChanges.returns({
			close: idle.resolve,
			[Symbol.asyncIterator]: () => ({ next: async () => idle.promise.then(() => ({ done: true })) }),
		});
		enabled = true;
		await configure();
		expect(retire.callCount).to.equal(2);
		await add.lastCall.args[2]();
		expect(retire.callCount).to.equal(3);
		enabled = false;
		await configure();
	});

	it('exposes content-free delivery pressure and only advances retirement freshness on a clean full sweep', async () => {
		const closed = Promise.withResolvers<void>();
		watchLoginChanges.returns({
			close: closed.resolve,
			[Symbol.asyncIterator]: () => ({ next: async () => closed.promise.then(() => ({ done: true })) }),
		});
		getDeliveryStats.resolves({
			pending: 12,
			largestQueue: 8,
			oldestAge: 300,
			maxRetries: 2,
			blocked: 1,
			reconciling: 1,
			refused: 1,
			destination: 'private-marker',
		});
		findByUsernames.returns({ toArray: async () => [] });
		retire.reset();
		retire.onFirstCall().rejects(new Error('private-marker'));
		const clock = sinon.useFakeTimers({ now: Date.UTC(2032, 0), toFake: ['Date'] });
		const sample = (name: string) => client.register.getSingleMetricAsString(`rocketchat_matrix_${name}`);
		enabled = true;
		try {
			await configure();
			const text = await client.register.metrics();
			expect(text).to.include('rocketchat_matrix_delivery_pending 12');
			expect(text).to.include('rocketchat_matrix_delivery_largest_queue 8');
			expect(text).to.include('rocketchat_matrix_delivery_reconciling 1');
			expect(text).to.include('rocketchat_matrix_delivery_refused 1');
			expect(text).to.include('rocketchat_matrix_delivery_oldest_seconds 300');
			expect(text).to.include('rocketchat_matrix_delivery_max_retries 2');
			expect(text).to.include('rocketchat_matrix_delivery_blocked 1');
			expect(text).to.include('rocketchat_matrix_delivery_healthy 0');
			expect(text).to.include('rocketchat_matrix_retirement_failures_total 1');
			expect(text).not.to.include('private-marker');
			expect(text).not.to.include(device);
			expect(text).not.to.include(mxid);
			expect(text).not.to.include('rc.test');
			sinon.assert.calledOnce(getDeliveryStats);
			const freshness = 'retirement_last_success_timestamp_seconds';
			expect(await sample(freshness)).not.to.include(` ${Date.now() / 1000}`);
			const periodic = add.lastCall.args[2];
			clock.tick(60_000);
			await periodic();
			const last = await sample(freshness);
			expect(last).to.include(` ${Date.now() / 1000}`);
			findByUsernames.throws(new Error('private-marker'));
			clock.tick(60_000);
			await periodic();
			expect(await sample(freshness)).to.equal(last);
			expect(await sample('retirement_failures_total')).to.include('rocketchat_matrix_retirement_failures_total 2');
		} finally {
			clock.restore();
			enabled = false;
			await configure();
		}
	});

	it('does not reopen the change stream after federation was disabled during SDK configuration', async () => {
		const configured = Promise.withResolvers<void>();
		configureSDK.returns(configured.promise);
		watchLoginChanges.resetHistory();
		enabled = true;
		const starting = configure();
		enabled = false;
		await configure();
		configured.resolve();
		await starting;
		sinon.assert.notCalled(watchLoginChanges);
	});
});
