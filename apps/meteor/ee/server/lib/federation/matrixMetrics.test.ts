import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import client from 'prom-client';
import sinon from 'sinon';

describe('Matrix delivery exporter', () => {
	const getDeliveryStats = sinon.stub();
	let enable: (enabled: boolean) => void;
	const below = { pending: 999, largestQueue: 499, oldestAge: 299, maxRetries: 4, blocked: 0, reconciling: 0, refused: 0 };

	before(async () => {
		mock.module('@rocket.chat/federation-matrix', { exports: { federationSDK: { getDeliveryStats } } });
		// The registry must capture the isolated SDK, not a live federation service.
		({ setMatrixMetricsEnabled: enable } = await import('./matrixMetrics'));
	});

	after(() => mock.restoreAll());

	it('trips each limit independently, exposes collection failure as unknown and recovers without stale samples', async () => {
		const clock = sinon.useFakeTimers({ toFake: ['Date'] });
		try {
			enable(false);
			expect(await client.register.metrics()).to.match(/^rocketchat_matrix_delivery_up NaN$/im);
			sinon.assert.notCalled(getDeliveryStats);
			enable(true);
			getDeliveryStats.resolves(below);
			const [one, concurrent] = await Promise.all([client.register.metrics(), client.register.metrics()]);
			expect(one).to.equal(concurrent);
			expect(one).to.include('rocketchat_matrix_delivery_healthy 1');
			sinon.assert.calledOnce(getDeliveryStats);
			for (const limit of [{ pending: 1000 }, { oldestAge: 300 }, { maxRetries: 5 }, { blocked: 1 }]) {
				clock.tick(5000);
				getDeliveryStats.resolves({ ...below, ...limit });
				expect(await client.register.metrics()).to.include('rocketchat_matrix_delivery_healthy 0');
			}
			clock.tick(5000);
			getDeliveryStats.resolves({ ...below, refused: 1, blocked: 1, reconciling: 1, destination: 'private-marker' });
			const refused = await client.register.metrics();
			expect(refused).to.match(/^rocketchat_matrix_delivery_refused 1$/m);
			expect(refused).not.to.include('private-marker');
			expect(refused).not.to.match(/^rocketchat_matrix_.*\{/m);
			clock.tick(5000);
			getDeliveryStats.rejects(new Error('private-marker'));
			const failed = await client.register.metrics();
			expect(failed).to.include('rocketchat_matrix_delivery_up 0');
			expect(failed).to.match(/^rocketchat_matrix_delivery_pending NaN$/im);
			expect(failed).to.match(/^rocketchat_matrix_delivery_healthy NaN$/im);
			expect(failed).not.to.include('private-marker');
			clock.tick(5000);
			getDeliveryStats.resolves({ pending: 0, largestQueue: 0, oldestAge: 0, maxRetries: 0, blocked: 0, reconciling: 0, refused: 0 });
			const healthy = await client.register.metrics();
			expect(healthy).to.include('rocketchat_matrix_delivery_up 1');
			expect(healthy).to.include('rocketchat_matrix_delivery_healthy 1');
			expect(healthy).to.include('rocketchat_matrix_delivery_pending 0');
		} finally {
			clock.restore();
		}
	});
});
