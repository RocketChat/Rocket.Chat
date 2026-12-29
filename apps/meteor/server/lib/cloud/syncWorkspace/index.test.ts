import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

class CloudOfflineLicenseError extends Error {}

const hasOfflineLicenseStub = sinon.stub();
const syncCloudDataStub = sinon.stub();
const announcementSyncStub = sinon.stub();
const legacySyncWorkspaceStub = sinon.stub();
const resetSupportedVersionsStub = sinon.stub();

let syncWorkspace: typeof import('./index').syncWorkspace;

describe('syncWorkspace', () => {
	before(async () => {
		mock.module('@rocket.chat/license', { exports: { License: { hasOfflineLicense: hasOfflineLicenseStub } } });
		mock.module('../../../../lib/errors/CloudOfflineLicenseError', { exports: { CloudOfflineLicenseError } });
		mock.module('../../../../lib/errors/CloudWorkspaceRegistrationError', {
			exports: { CloudWorkspaceRegistrationError: class extends Error {} },
		});
		mock.module('../../logger/system', { exports: { SystemLogger: { debug: sinon.stub(), info: sinon.stub(), error: sinon.stub() } } });
		mock.module('../getWorkspaceAccessToken', {
			exports: {
				CloudWorkspaceAccessTokenEmptyError: class extends Error {},
				CloudWorkspaceAccessTokenError: class extends Error {},
				isAbortError: () => false,
				isCloudConnectionError: (err: { type?: string }) => err.type === 'system',
			},
		});
		mock.module('../supportedVersionsToken/supportedVersionsToken', {
			exports: { getCachedSupportedVersionsToken: { reset: resetSupportedVersionsStub } },
		});
		mock.module('./announcementSync', { exports: { announcementSync: announcementSyncStub } });
		mock.module('./legacySyncWorkspace', { exports: { legacySyncWorkspace: legacySyncWorkspaceStub } });
		mock.module('./syncCloudData', { exports: { syncCloudData: syncCloudDataStub } });
		({ syncWorkspace } = await import('./index'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		hasOfflineLicenseStub.reset();
		syncCloudDataStub.reset();
		announcementSyncStub.reset();
		legacySyncWorkspaceStub.reset();
		resetSupportedVersionsStub.reset();
		hasOfflineLicenseStub.returns(true);
	});

	it('should skip the sync with an offline license', async () => {
		await syncWorkspace();

		expect(syncCloudDataStub.called).to.be.false;
		expect(announcementSyncStub.called).to.be.false;
		expect(resetSupportedVersionsStub.calledOnce).to.be.true;
	});

	it('should try the sync with an offline license when ignoreOfflineLicense is set', async () => {
		await syncWorkspace({ ignoreOfflineLicense: true });

		expect(syncCloudDataStub.calledOnceWith({ ignoreOfflineLicense: true })).to.be.true;
		expect(announcementSyncStub.called).to.be.false;
		expect(resetSupportedVersionsStub.calledOnce).to.be.true;
	});

	it('should throw CloudOfflineLicenseError when the cloud cannot be reached with an offline license', async () => {
		syncCloudDataStub.rejects(Object.assign(new Error('connect ECONNREFUSED'), { type: 'system' }));

		await expect(syncWorkspace({ ignoreOfflineLicense: true })).to.be.rejectedWith(CloudOfflineLicenseError);
		expect(resetSupportedVersionsStub.calledOnce).to.be.true;
	});

	it('should rethrow other failures with an offline license as they are', async () => {
		const refusal = new Error('Failed to connect to Rocket.Chat Cloud: forbidden');
		syncCloudDataStub.rejects(refusal);

		await expect(syncWorkspace({ ignoreOfflineLicense: true })).to.be.rejectedWith(refusal);
	});

	it('should run the full sync without an offline license', async () => {
		hasOfflineLicenseStub.returns(false);

		await syncWorkspace({ ignoreOfflineLicense: true });

		expect(announcementSyncStub.calledOnce).to.be.true;
		expect(syncCloudDataStub.calledOnceWith()).to.be.true;
	});
});
