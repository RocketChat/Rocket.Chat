import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const acquireWriteLease = sinon.stub();
const renewWriteLease = sinon.stub();
const releaseWriteLease = sinon.stub();
const beginCleanup = sinon.stub();
const renewCleanup = sinon.stub();
const releaseCleanupOwner = sinon.stub();
const removeExpiredLeases = sinon.stub();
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
			renewGuestHistoryCleanupById: renewCleanup,
			releaseGuestHistoryCleanupOwnerById: releaseCleanupOwner,
			removeExpiredGuestHistoryWriteLeasesById: removeExpiredLeases,
			hasGuestHistoryWriteLeasesById: hasWriteLeases,
			finishGuestHistoryCleanupById: finishCleanup,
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
		renewCleanup.reset();
		renewCleanup.resolves(true);
		releaseCleanupOwner.reset();
		releaseCleanupOwner.resolves();
		removeExpiredLeases.reset();
		removeExpiredLeases.resolves();
		hasWriteLeases.reset();
		hasWriteLeases.resolves(false);
		finishCleanup.reset();
		finishCleanup.resolves();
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

		await leases.withGuestHistoryCleanupLease('visitor-one', leases.waitForGuestHistoryWritesToFinish.bind(null, 'visitor-one'));

		expect(beginCleanup.calledOnce).to.be.true;
		expect(removeExpiredLeases.calledTwice).to.be.true;
		expect(finishCleanup.calledOnce).to.be.true;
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
			await leases.waitForGuestHistoryWritesToFinish('visitor-one');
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
