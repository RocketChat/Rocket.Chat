import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { Cloud } from '@rocket.chat/core-typings';
import { BannerPlatform } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

const Banner = {
	create: sinon.stub(),
	disable: sinon.stub(),
	removeExpired: sinon.stub(),
};

const SystemLogger = { error: sinon.stub() };

let handleAnnouncementsOnWorkspaceSync: typeof import('./handleCommsSync').handleAnnouncementsOnWorkspaceSync;

const DAY_MS = 24 * 60 * 60 * 1000;

const announcement: Cloud.Announcement = {
	_id: 'announcement-id',
	_updatedAt: new Date(),
	platform: [BannerPlatform.Web],
	createdAt: new Date(),
	startAt: new Date(),
	expireAt: new Date(Date.now() + 2 * DAY_MS),
	createdBy: 'cloud',
	surface: 'banner',
	selector: { roles: ['admin'] },
	view: { appId: '', viewId: 'announcement-id', blocks: [] },
};

describe('handleAnnouncementsOnWorkspaceSync', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { Banner, NPS: {} } });
		mock.module('../../../services/nps/getAndCreateNpsSurvey', { exports: { getAndCreateNpsSurvey: sinon.stub() } });
		mock.module('../../logger/system', { exports: { SystemLogger } });
		({ handleAnnouncementsOnWorkspaceSync } = await import('./handleCommsSync'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		Banner.create.reset();
		Banner.disable.reset();
		Banner.removeExpired.reset();
		SystemLogger.error.reset();
	});

	it('should remove the cloud announcements that expired more than a week ago', async () => {
		const before = Date.now();

		await handleAnnouncementsOnWorkspaceSync({ create: [] });

		expect(Banner.removeExpired.calledOnce).to.be.true;
		const [createdBy, date] = Banner.removeExpired.firstCall.args;
		expect(createdBy).to.be.equal('cloud');
		expect(date.getTime()).to.be.within(before - 7 * DAY_MS, Date.now() - 7 * DAY_MS);
	});

	it('should store each announcement as a cloud announcement banner for the roles it selects', async () => {
		await handleAnnouncementsOnWorkspaceSync({ create: [announcement], delete: ['deleted-id'] });

		expect(Banner.disable.calledOnceWith('deleted-id')).to.be.true;
		expect(Banner.create.calledOnce).to.be.true;
		expect(Banner.create.firstCall.args[0]).to.include({ _id: 'announcement-id' });
		expect(Banner.create.firstCall.args[0].roles).to.deep.equal(['admin']);
		expect(Banner.create.firstCall.args[0].view.appId).to.be.equal('cloud-announcements-core');
	});

	// Cloud may renew an expired announcement under the same ID; removing first would drop it and its dismissals
	it('should store the announcements before removing the expired ones', async () => {
		await handleAnnouncementsOnWorkspaceSync({ create: [announcement], delete: ['deleted-id'] });

		expect(Banner.removeExpired.calledAfter(Banner.create)).to.be.true;
		expect(Banner.removeExpired.calledAfter(Banner.disable)).to.be.true;
	});

	it('should complete the sync when removing the expired announcements fails', async () => {
		Banner.removeExpired.rejects(new Error('cleanup failed'));

		await handleAnnouncementsOnWorkspaceSync({ create: [announcement] });

		expect(Banner.create.calledOnce).to.be.true;
		expect(SystemLogger.error.calledOnce).to.be.true;
	});
});
