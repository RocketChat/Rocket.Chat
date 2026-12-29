import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const acquireWriteLease = sinon.stub();
const renewWriteLease = sinon.stub();
const releaseWriteLease = sinon.stub();
const beginCleanup = sinon.stub();
const startSweep = sinon.stub();
const renewCleanup = sinon.stub();
const releaseCleanupOwner = sinon.stub();
const hasExpiredLeases = sinon.stub();
const findVisitor = sinon.stub();
const hasWriteLeases = sinon.stub();
const finishCleanup = sinon.stub();

let leases: typeof import('./guestHistoryWriteLease');

describe('guest history write leases', () => {
	before(async () => {
		mock.module('@rocket.chat/random', { exports: { Random: { id: sinon.stub().returns('lease-one') } } });
		leases = await import('./guestHistoryWriteLease');
		mockModel('LivechatVisitors', {
			acquireGuestHistoryWriteLeaseByToken: acquireWriteLease,
			renewGuestHistoryWriteLeaseByToken: renewWriteLease,
			releaseGuestHistoryWriteLeaseByToken: releaseWriteLease,
			beginGuestHistoryCleanupById: beginCleanup,
			startGuestHistorySweepById: startSweep,
			renewGuestHistoryCleanupById: renewCleanup,
			releaseGuestHistoryCleanupOwnerById: releaseCleanupOwner,
			hasExpiredGuestHistoryWriteLeasesById: hasExpiredLeases,
			findOneById: findVisitor,
			hasGuestHistoryWriteLeasesById: hasWriteLeases,
			disableById: finishCleanup,
		});
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		acquireWriteLease.reset();
		acquireWriteLease.resolves(true);
		renewWriteLease.reset();
		renewWriteLease.resolves(true);
		releaseWriteLease.reset();
		releaseWriteLease.resolves();
		beginCleanup.reset();
		beginCleanup.resolves(true);
		startSweep.reset();
		startSweep.resolves(true);
		renewCleanup.reset();
		renewCleanup.resolves(true);
		releaseCleanupOwner.reset();
		releaseCleanupOwner.resolves();
		hasExpiredLeases.reset();
		hasExpiredLeases.resolves(false);
		findVisitor.reset();
		hasWriteLeases.reset();
		hasWriteLeases.resolves(false);
		finishCleanup.reset();
		finishCleanup.resolves({ matchedCount: 1 });
	});

	it('holds an accepted write lease until the operation settles', async () => {
		let finishWrite!: () => void;
		const writeGate = new Promise<void>((resolve) => {
			finishWrite = resolve;
		});
		let settled = false;

		const write = leases
			.withGuestHistoryWriteLease('visitor-token', () => writeGate)
			.then(() => {
				settled = true;
			});
		await new Promise<void>((resolve) => setImmediate(resolve));

		expect(acquireWriteLease.calledOnce).to.be.true;
		expect(releaseWriteLease.notCalled).to.be.true;
		expect(settled).to.be.false;

		finishWrite();
		await write;

		expect(releaseWriteLease.calledOnceWithExactly('visitor-token', 'lease-one')).to.be.true;
	});

	it('rejects writes after cleanup has closed the gate', async () => {
		acquireWriteLease.resolves(false);
		const operation = sinon.stub().resolves();

		await expect(leases.withGuestHistoryWriteLease('visitor-token', operation)).to.be.rejectedWith('invalid-token');

		expect(operation.notCalled).to.be.true;
		expect(releaseWriteLease.notCalled).to.be.true;
	});

	it('waits for accepted writes to finish before cleanup proceeds', async () => {
		hasWriteLeases.onFirstCall().resolves(true);
		hasWriteLeases.onSecondCall().resolves(false);

		await leases.withGuestHistoryCleanupLease('visitor-one', async () => undefined);

		expect(beginCleanup.calledOnce).to.be.true;
		expect(hasExpiredLeases.calledOnce).to.be.true;
		expect(finishCleanup.calledOnceWithExactly('visitor-one', 'lease-one')).to.be.true;
	});

	it('skips an already disabled visitor when retrying contact removal', async () => {
		beginCleanup.resolves(false);
		findVisitor.resolves({ disabled: true });
		const operation = sinon.stub().resolves();

		await leases.withGuestHistoryCleanupLease('visitor-one', operation);

		expect(operation.notCalled).to.be.true;
		expect(finishCleanup.notCalled).to.be.true;
	});

	it('still rejects competing cleanup of an enabled visitor', async () => {
		beginCleanup.resolves(false);
		findVisitor.resolves({ disabled: false });
		const operation = sinon.stub().resolves();

		await expect(leases.withGuestHistoryCleanupLease('visitor-one', operation)).to.be.rejectedWith(
			'error-guest-history-cleanup-in-progress',
		);
		expect(operation.notCalled).to.be.true;
	});

	it('does not sweep history when a writer has expired but has not released its lease', async () => {
		hasWriteLeases.resolves(true);
		hasExpiredLeases.resolves(true);
		const sweep = sinon.stub().resolves();
		const cleanup = () => leases.withGuestHistoryCleanupLease('visitor-one', sweep);

		await expect(cleanup()).to.be.rejectedWith('error-guest-history-cleanup-in-progress');
		expect(sweep.notCalled).to.be.true;
		expect(finishCleanup.notCalled).to.be.true;
		expect(releaseCleanupOwner.calledOnce).to.be.true;

		hasWriteLeases.resolves(false);
		await cleanup();
		expect(sweep.calledOnce).to.be.true;
		expect(finishCleanup.calledOnce).to.be.true;
	});

	it('does not start deleting records if another owner took over while waiting for writers', async () => {
		startSweep.resolves(false);
		const sweep = sinon.stub().resolves();
		await expect(leases.withGuestHistoryCleanupLease('visitor-one', sweep)).to.be.rejectedWith('Guest history lease was lost');
		expect(sweep.notCalled).to.be.true;
		expect(finishCleanup.notCalled).to.be.true;
	});

	it('waits for a pending renewal before disabling the visitor', async () => {
		const clock = sinon.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
		try {
			const renewal = Promise.withResolvers<boolean>();
			renewCleanup.returns(renewal.promise);
			const cleanup = leases.withGuestHistoryCleanupLease('visitor-one', async () => {
				clock.tick(60_000);
			});
			await new Promise<void>((resolve) => setImmediate(resolve));
			expect(renewCleanup.calledOnce).to.be.true;
			expect(finishCleanup.notCalled).to.be.true;

			renewal.resolve(true);
			await cleanup;
			expect(finishCleanup.calledOnce).to.be.true;
		} finally {
			clock.restore();
		}
	});

	it('releases the owner for retry if disabling fails', async () => {
		finishCleanup.rejects(new Error('disable failed'));
		await expect(leases.withGuestHistoryCleanupLease('visitor-one', async () => undefined)).to.be.rejectedWith('disable failed');
		expect(releaseCleanupOwner.calledOnceWithExactly('visitor-one', 'lease-one')).to.be.true;
	});

	it('rejects finalization if another owner has taken over', async () => {
		finishCleanup.resolves({ matchedCount: 0 });
		await expect(leases.withGuestHistoryCleanupLease('visitor-one', async () => undefined)).to.be.rejectedWith(
			'Guest history lease was lost',
		);
	});

	it('keeps cleanup waiting when an upload was accepted before the gate closed', async () => {
		let activeWrites = 0;
		acquireWriteLease.callsFake(async () => {
			activeWrites++;
			return true;
		});
		releaseWriteLease.callsFake(async () => {
			activeWrites--;
		});
		hasWriteLeases.callsFake(async () => activeWrites > 0);
		let finishUpload!: () => void;
		const uploadGate = new Promise<void>((resolve) => {
			finishUpload = resolve;
		});
		const cleanupStarted = sinon.stub();
		let cleanupOperationFinished = false;

		const upload = leases.withGuestHistoryWriteLease('visitor-token', () => uploadGate);
		await new Promise<void>((resolve) => setImmediate(resolve));
		const cleanup = leases.withGuestHistoryCleanupLease('visitor-one', async () => {
			cleanupStarted();
			cleanupOperationFinished = true;
		});
		await new Promise<void>((resolve) => setImmediate(resolve));

		expect(cleanupStarted.notCalled).to.be.true;
		expect(cleanupOperationFinished).to.be.false;

		finishUpload();
		await Promise.all([upload, cleanup]);

		expect(cleanupStarted.calledOnce).to.be.true;
	});

	it('keeps the visitor write gate closed when cleanup fails so retry can resume safely', async () => {
		await expect(
			leases.withGuestHistoryCleanupLease('visitor-one', async () => Promise.reject(new Error('cleanup failed'))),
		).to.be.rejectedWith('cleanup failed');

		expect(releaseCleanupOwner.calledOnceWithExactly('visitor-one', 'lease-one')).to.be.true;
		expect(finishCleanup.notCalled).to.be.true;
	});
});
