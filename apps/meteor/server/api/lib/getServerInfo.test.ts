import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IWorkspaceInfo } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

const hasPermissionAsyncMock = sinon.stub();
const getCachedSupportedVersionsTokenMock = sinon.stub();
const settingsGetMock = sinon.stub();

const minimumClientVersions = { desktop: '3.0.0', mobile: '3.0.0' };
const commonInfo = {
	workspaceUrl: 'https://open.rocket.chat',
	hashedWorkspaceUrl: 'hashed-url',
	minimumClientVersions,
	cloudWorkspaceId: 'workspace-id',
};

describe('#getServerInfo()', () => {
	let getServerInfo: (userId?: string) => Promise<IWorkspaceInfo>;

	before(async () => {
		mock.module('../../../rocketchat.info', {
			exports: {
				Info: { version: '3.0.1' },
				minimumClientVersions,
			},
		});
		mock.module('@rocket.chat/license', {
			exports: {
				License: {
					getWorkspaceUrl: () => commonInfo.workspaceUrl,
					getHashedWorkspaceUrl: () => commonInfo.hashedWorkspaceUrl,
				},
			},
		});
		mock.module('../../lib/authorization/hasPermission', {
			exports: { hasPermissionAsync: hasPermissionAsyncMock },
		});
		mock.module('../../lib/cloud/supportedVersionsToken/supportedVersionsToken', {
			exports: {
				getCachedSupportedVersionsToken: getCachedSupportedVersionsTokenMock,
				wrapPromise: (promise: Promise<unknown>) =>
					promise.then(
						(result) => ({ success: true, result }),
						(error) => ({ success: false, error }),
					),
			},
		});
		mock.module('../../settings', {
			exports: { settings: { get: settingsGetMock } },
		});
		({ getServerInfo } = await import('./getServerInfo'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		hasPermissionAsyncMock.reset();
		getCachedSupportedVersionsTokenMock.reset();
		getCachedSupportedVersionsTokenMock.resolves(undefined);
		settingsGetMock.reset();
		settingsGetMock.withArgs('Cloud_Workspace_Id').returns(commonInfo.cloudWorkspaceId);
	});

	it('should return the version without the patch number when there is no user', async () => {
		expect(await getServerInfo(undefined)).to.be.eql({ ...commonInfo, version: '3.0' });
		expect(hasPermissionAsyncMock.notCalled).to.be.true;
	});

	it('should return the version without the patch number when the user cannot view statistics', async () => {
		hasPermissionAsyncMock.resolves(false);

		expect(await getServerInfo('userId')).to.be.eql({ ...commonInfo, version: '3.0' });
		expect(hasPermissionAsyncMock.calledOnceWithExactly('userId', 'view-statistics')).to.be.true;
	});

	it('should return the full version and info when the user can view statistics', async () => {
		hasPermissionAsyncMock.resolves(true);

		expect(await getServerInfo('userId')).to.be.eql({ ...commonInfo, version: '3.0.1', info: { version: '3.0.1' } });
	});

	it('should include the signed supported versions when the cloud token is available', async () => {
		getCachedSupportedVersionsTokenMock.resolves('signedJwt');

		expect(await getServerInfo(undefined)).to.be.eql({ ...commonInfo, version: '3.0', supportedVersions: { signed: 'signedJwt' } });
	});

	it('should leave out the supported versions when the cloud token is empty', async () => {
		getCachedSupportedVersionsTokenMock.resolves('');

		expect(await getServerInfo(undefined)).to.be.eql({ ...commonInfo, version: '3.0' });
	});

	it('should still answer, without the supported versions, when fetching the cloud token fails', async () => {
		getCachedSupportedVersionsTokenMock.rejects(new Error('unavailable'));

		expect(await getServerInfo(undefined)).to.be.eql({ ...commonInfo, version: '3.0' });
	});
});
