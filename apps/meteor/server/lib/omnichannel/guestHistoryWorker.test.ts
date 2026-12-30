import { afterEach, describe, it } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { hasWorkerExited } from './guestHistoryWorker';

describe('guest history worker recovery', () => {
	const current = { scope: 'local', pid: 1 };
	const worker = { scope: 'local', pid: 2 };
	afterEach(() => sinon.restore());

	it('only treats a missing process in the same PID namespace as stopped', () => {
		const probe = sinon.stub(process, 'kill').throws(Object.assign(new Error(), { code: 'ESRCH' }));
		expect(hasWorkerExited(undefined, current)).to.be.false;
		expect(hasWorkerExited({ ...worker, scope: 'other' }, current)).to.be.false;
		expect(hasWorkerExited({ ...worker, pid: 0 }, current)).to.be.false;
		expect(probe.notCalled).to.be.true;
		expect(hasWorkerExited(worker, current)).to.be.true;
		expect(probe.calledOnceWithExactly(worker.pid, 0)).to.be.true;
	});

	it('keeps the lease when the process exists or its status is unknown', () => {
		const probe = sinon.stub(process, 'kill').returns(true);
		expect(hasWorkerExited(worker, current)).to.be.false;
		probe.throws(Object.assign(new Error(), { code: 'EPERM' }));
		expect(hasWorkerExited(worker, current)).to.be.false;
	});
});
