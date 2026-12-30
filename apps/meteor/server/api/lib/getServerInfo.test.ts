import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const hasPermissionAsyncMock = sinon.stub();
const getCachedSupportedVersionsTokenMock = sinon.stub();
const settingsMock = new Map<string, string>();

const Info = { version: '3.0.1' };
const minimumClientVersions = { desktop: '1.0.0', mobile: '2.0.0' };

const publicInfo = {
	workspaceUrl: 'open.example.com',
	hashedWorkspaceUrl: 'hashed-url',
	version: '3.0',
	minimumClientVersions,
	cloudWorkspaceId: 'workspace-id',
};

describe('#getServerInfo()', () => {
	let getServerInfo: typeof import('./getServerInfo').getServerInfo;
	before(async () => {
		mock.module('@rocket.chat/license', {
			exports: {
				License: {
					getWorkspaceUrl: () => publicInfo.workspaceUrl,
					getHashedWorkspaceUrl: () => publicInfo.hashedWorkspaceUrl,
				},
			},
		});
		mock.module('../../../rocketchat.info', {
			exports: { Info, minimumClientVersions },
		});
		mock.module('../../lib/authorization/hasPermission', {
			exports: { hasPermissionAsync: hasPermissionAsyncMock },
		});
		mock.module('../../lib/cloud/supportedVersionsToken/supportedVersionsToken', {
			exports: {
				getCachedSupportedVersionsToken: getCachedSupportedVersionsTokenMock,
				wrapPromise: <T>(promise: Promise<T>) =>
					promise.then(
						(result) => ({ success: true, result }),
						(error) => ({ success: false, error }),
					),
			},
		});
		mock.module('../../settings', {
			exports: { settings: settingsMock },
		});
		({ getServerInfo } = await import('./getServerInfo'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		hasPermissionAsyncMock.reset();
		getCachedSupportedVersionsTokenMock.reset();
		getCachedSupportedVersionsTokenMock.resolves(undefined);
		settingsMock.set('Cloud_Workspace_Id', publicInfo.cloudWorkspaceId);
	});

	it('should return only public data, with a trimmed version, when there is no user', async () => {
		expect(await getServerInfo(undefined)).to.be.eql(publicInfo);
		expect(hasPermissionAsyncMock.called).to.be.false;
	});

	it('should not expose info to a user without the view-statistics permission', async () => {
		hasPermissionAsyncMock.resolves(false);
		expect(await getServerInfo('userId')).to.be.eql(publicInfo);
		expect(hasPermissionAsyncMock.calledOnceWithExactly('userId', 'view-statistics')).to.be.true;
	});

	it('should return info and the full version to a user with permission', async () => {
		hasPermissionAsyncMock.resolves(true);
		expect(await getServerInfo('userId')).to.be.eql({ ...publicInfo, version: '3.0.1', info: Info });
	});

	it('should include the signed supported versions token when available', async () => {
		getCachedSupportedVersionsTokenMock.resolves('signedJwt');
		expect(await getServerInfo(undefined)).to.be.eql({ ...publicInfo, supportedVersions: { signed: 'signedJwt' } });
	});

	it('should omit supported versions when fetching the token fails', async () => {
		getCachedSupportedVersionsTokenMock.rejects(new Error('cloud unavailable'));
		expect(await getServerInfo(undefined)).to.be.eql(publicInfo);
	});
});
