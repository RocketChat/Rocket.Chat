import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

class CloudWorkspaceRegistrationError extends Error {}
class CloudWorkspaceAccessTokenError extends Error {}
class CloudWorkspaceAccessTokenEmptyError extends Error {}

const hasOfflineLicense = sinon.stub();
const retrieveRegistrationStatus = sinon.stub();
const renewWorkspaceAccessToken = sinon.stub();
const announcementSync = sinon.stub();
const syncCloudData = sinon.stub();
const legacySyncWorkspace = sinon.stub();

let syncWorkspace: typeof import('./index').syncWorkspace;

describe('syncWorkspace', () => {
	before(async () => {
		mock.module('@rocket.chat/license', { exports: { License: { hasOfflineLicense } } });
		mock.module('../../../../lib/errors/CloudWorkspaceRegistrationError', { exports: { CloudWorkspaceRegistrationError } });
		mock.module('../../logger/system', { exports: { SystemLogger: { debug: sinon.stub(), info: sinon.stub(), error: sinon.stub() } } });
		mock.module('../getWorkspaceAccessToken', {
			exports: {
				CloudWorkspaceAccessTokenEmptyError,
				CloudWorkspaceAccessTokenError,
				isAbortError: () => false,
				renewWorkspaceAccessToken,
			},
		});
		mock.module('../retrieveRegistrationStatus', { exports: { retrieveRegistrationStatus } });
		mock.module('../supportedVersionsToken/supportedVersionsToken', {
			exports: { getCachedSupportedVersionsToken: { reset: sinon.stub() } },
		});
		mock.module('./announcementSync', { exports: { announcementSync } });
		mock.module('./legacySyncWorkspace', { exports: { legacySyncWorkspace } });
		mock.module('./syncCloudData', { exports: { syncCloudData } });
		({ syncWorkspace } = await import('./index'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		[
			hasOfflineLicense,
			retrieveRegistrationStatus,
			renewWorkspaceAccessToken,
			announcementSync,
			syncCloudData,
			legacySyncWorkspace,
		].forEach((stub) => stub.reset());
		hasOfflineLicense.returns(false);
		retrieveRegistrationStatus.resolves({ workspaceRegistered: true });
		renewWorkspaceAccessToken.resolves('token');
	});

	it('should sync announcements and cloud data with one access token', async () => {
		await syncWorkspace();

		expect(renewWorkspaceAccessToken.calledOnce).to.be.true;
		expect(announcementSync.calledOnceWith('token')).to.be.true;
		expect(syncCloudData.calledOnceWith('token')).to.be.true;
		expect(legacySyncWorkspace.called).to.be.false;
	});

	it('should not contact cloud when the license is offline', async () => {
		hasOfflineLicense.returns(true);

		await syncWorkspace();

		expect(renewWorkspaceAccessToken.called).to.be.false;
	});

	it('should contact cloud when the license is offline and the manual sync is forced', async () => {
		hasOfflineLicense.returns(true);

		await syncWorkspace({ forceManualSync: true });

		expect(syncCloudData.calledOnceWith('token')).to.be.true;
	});
});
