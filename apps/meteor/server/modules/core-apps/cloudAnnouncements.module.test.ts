import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { UiKitCoreAppViewClosedPayload } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { InvalidCoreAppInteractionError } from '../../../lib/errors/InvalidCoreAppInteractionError';

const mockedBannerDismiss = sinon.stub();
const mockedBannersFindByIds = sinon.stub();
const mockedServerFetch = sinon.stub();
const mockedGetWorkspaceAccessToken = sinon.stub();
const mockedAssertNotOfflineLicense = sinon.stub();
const mockedSyncWorkspace = sinon.stub();
const mockedSystemLoggerError = sinon.stub();
const mockedSettingsGet = sinon.stub();

let CloudAnnouncementsModule: typeof import('./cloudAnnouncements.module').CloudAnnouncementsModule;

describe('CloudAnnouncementsModule', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				Banner: {
					dismiss: mockedBannerDismiss,
				},
			},
		});
		mock.module('@rocket.chat/server-fetch', {
			exports: {
				serverFetch: mockedServerFetch,
			},
		});
		mock.module('../../lib/cloud', {
			exports: {
				getWorkspaceAccessToken: mockedGetWorkspaceAccessToken,
			},
		});
		mock.module('../../lib/cloud/offlineLicense', {
			exports: {
				assertNotOfflineLicense: mockedAssertNotOfflineLicense,
			},
		});
		mock.module('../../lib/cloud/syncWorkspace', {
			exports: {
				syncWorkspace: mockedSyncWorkspace,
			},
		});
		mock.module('../../lib/logger/system', {
			exports: {
				SystemLogger: {
					error: mockedSystemLoggerError,
				},
			},
		});
		mock.module('../../settings', {
			exports: {
				settings: {
					get: mockedSettingsGet,
				},
			},
		});

		({ CloudAnnouncementsModule } = await import('./cloudAnnouncements.module'));
		mockModel('Banners', {
			findByIds: mockedBannersFindByIds,
		});
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		mockedBannerDismiss.reset();
		mockedBannersFindByIds.reset();
		mockedServerFetch.reset();
		mockedGetWorkspaceAccessToken.reset();
		mockedAssertNotOfflineLicense.reset();
		mockedSyncWorkspace.reset();
		mockedSystemLoggerError.reset();
		mockedSettingsGet.reset();

		mockedGetWorkspaceAccessToken.resolves('test-token');
		mockedSettingsGet.returns('https://cloud.example.com');
		mockedBannerDismiss.resolves();
		mockedBannersFindByIds.returns({
			toArray: async () => [{ _id: 'announcement-1', surface: 'modal' }],
		});
		mockedServerFetch.resolves({
			ok: true,
			json: async () => ({
				serverInteraction: {
					type: 'modal.close',
					appId: 'cloud-announcements-core',
					triggerId: 'trigger-1',
				},
			}),
		});
	});

	it('should forward viewClosed payload with viewId and no id without rejecting', async () => {
		class TestCloudAnnouncementsModule extends CloudAnnouncementsModule {
			public testHandlePayload(payload: UiKitCoreAppViewClosedPayload) {
				return this.handlePayload(payload);
			}
		}

		const module = new TestCloudAnnouncementsModule();
		const payload = {
			appId: 'cloud-announcements-core',
			type: 'viewClosed',
			triggerId: 'trigger-1',
			user: {
				_id: 'user-1',
				username: 'john',
				name: 'John',
			},
			payload: {
				view: {
					viewId: 'announcement-1',
				},
				isCleared: true,
			},
		} as unknown as UiKitCoreAppViewClosedPayload;

		const handleResult = await module.testHandlePayload(payload);
		expect(handleResult).to.deep.equal({
			type: 'modal.close',
			appId: 'cloud-announcements-core',
			triggerId: 'trigger-1',
		});
		expect(mockedServerFetch.calledOnce).to.be.true;
		expect(mockedSystemLoggerError.called).to.be.false;

		const [, requestInit] = mockedServerFetch.firstCall.args;
		const body = JSON.parse(requestInit.body);
		expect(body.type).to.equal('viewClosed');
		expect(body.payload.viewId).to.equal('announcement-1');
		expect(body.payload.isCleared).to.equal(true);
	});

	it('should dismiss banner and resolve viewClosed with viewId and no id', async () => {
		const module = new CloudAnnouncementsModule();
		const payload = {
			appId: 'cloud-announcements-core',
			type: 'viewClosed',
			triggerId: 'trigger-1',
			user: {
				_id: 'user-1',
				username: 'john',
				name: 'John',
			},
			payload: {
				view: {
					viewId: 'announcement-1',
				},
				isCleared: true,
			},
		} as unknown as UiKitCoreAppViewClosedPayload;

		const result = await module.viewClosed(payload);
		expect(result).to.deep.equal({
			type: 'modal.close',
			triggerId: 'trigger-1',
			appId: 'cloud-announcements-core',
			viewId: 'announcement-1',
		});
		expect(mockedBannerDismiss.calledOnceWith('user-1', 'announcement-1')).to.be.true;

		await new Promise<void>((resolve) => {
			setImmediate(resolve);
		});

		expect(mockedServerFetch.calledOnce).to.be.true;
		expect(mockedSystemLoggerError.called).to.be.false;
	});

	it('should forward the resolved announcement id when viewId does not match a banner', async () => {
		mockedBannersFindByIds.returns({
			toArray: async () => [{ _id: 'legacy', surface: 'modal' }],
		});

		const module = new CloudAnnouncementsModule();
		const payload = {
			appId: 'cloud-announcements-core',
			type: 'viewClosed',
			triggerId: 'trigger-1',
			user: {
				_id: 'user-1',
				username: 'john',
				name: 'John',
			},
			payload: {
				view: {
					viewId: 'missing',
					id: 'legacy',
				},
				isCleared: true,
			},
		} as unknown as UiKitCoreAppViewClosedPayload;

		const result = await module.viewClosed(payload);
		expect(result).to.deep.equal({
			type: 'modal.close',
			triggerId: 'trigger-1',
			appId: 'cloud-announcements-core',
			viewId: 'legacy',
		});
		expect(mockedBannerDismiss.calledOnceWith('user-1', 'legacy')).to.be.true;

		await new Promise<void>((resolve) => {
			setImmediate(resolve);
		});

		expect(mockedServerFetch.calledOnce).to.be.true;
		expect(mockedSystemLoggerError.called).to.be.false;

		const [, requestInit] = mockedServerFetch.firstCall.args;
		const body = JSON.parse(requestInit.body);
		expect(body.type).to.equal('viewClosed');
		expect(body.payload.viewId).to.equal('legacy');
		expect(body.payload.view.viewId).to.equal('legacy');
	});

	it('should catch and log InvalidCoreAppInteractionError inside handlePayload and return undefined', async () => {
		class TestCloudAnnouncementsModule extends CloudAnnouncementsModule {
			public testHandlePayload(payload: UiKitCoreAppViewClosedPayload) {
				return this.handlePayload(payload);
			}
		}

		const module = new TestCloudAnnouncementsModule();
		const invalidPayload = {
			appId: 'cloud-announcements-core',
			type: 'viewClosed',
			triggerId: 'trigger-1',
			user: {
				_id: 'user-1',
				username: 'john',
				name: 'John',
			},
			payload: {
				view: {},
				isCleared: false,
			},
		} as unknown as UiKitCoreAppViewClosedPayload;

		const result = await module.testHandlePayload(invalidPayload);

		expect(result).to.be.undefined;
		expect(mockedSystemLoggerError.calledOnce).to.be.true;
		expect(mockedSystemLoggerError.firstCall.args[0].err).to.be.instanceOf(InvalidCoreAppInteractionError);
		expect(mockedServerFetch.called).to.be.false;
	});
});
