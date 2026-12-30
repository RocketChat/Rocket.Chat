import { afterEach, before, describe, it } from 'node:test';

import { api } from '@rocket.chat/core-services';
import { BannerPlatform } from '@rocket.chat/core-typings';
import type { IBanner, IBannerDismiss } from '@rocket.chat/core-typings';
import { BaseRaw } from '@rocket.chat/models';
import { mockDatabase, mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import type { FindCursor, FindOptions } from 'mongodb';
import sinon from 'sinon';

import { SystemLogger } from '../../lib/logger/system';
import { BannerService } from './service';

class BannerModel extends BaseRaw<any> {
	findActiveByRoleOrId(
		_roles: string[],
		_platform: BannerPlatform,
		_bannerId?: string,
		_options?: FindOptions<IBanner>,
	): FindCursor<IBanner> {
		return {} as unknown as FindCursor<IBanner>;
	}

	override findOneById(): Promise<any> {
		return Promise.resolve(null);
	}

	createOrUpdate(_banner: IBanner): Promise<any> {
		return Promise.resolve({});
	}

	clearPendingNotification(_bannerId: string, _pendingNotificationId: string | undefined): Promise<any> {
		return Promise.resolve({});
	}

	disable(_bannerId: string, _pendingNotificationId: string): Promise<any> {
		return Promise.resolve({});
	}

	findByCreatorExpiredBefore(): FindCursor<Pick<IBanner, '_id'>> {
		return {} as unknown as FindCursor<Pick<IBanner, '_id'>>;
	}

	removeByCreatorExpiredBefore(): Promise<any> {
		return Promise.resolve({});
	}
}

class BannerDismissModel extends BaseRaw<any> {
	findByUserIdAndBannerId(): FindCursor<Pick<IBannerDismiss, 'bannerId'>> {
		return {} as unknown as FindCursor<Pick<IBannerDismiss, 'bannerId'>>;
	}

	removeByBannerIds(): Promise<any> {
		return Promise.resolve({});
	}
}

class UserModel extends BaseRaw<any> {
	override findOneById(): Promise<any> {
		return Promise.resolve({});
	}
}

function findCursorFactory<T>(items: T[]): FindCursor<T> {
	return {
		toArray: () => Promise.resolve(items),
		map: <U>(fn: (item: T) => U) => findCursorFactory(items.map(fn)),
	} as unknown as FindCursor<T>;
}

const bannersModel = new BannerModel({ collection: () => ({}) } as unknown as any, 'banner');
const bannerDismissModel = new BannerDismissModel({ collection: () => ({}) } as unknown as any, 'banner_dismiss');
const userModel = new UserModel({ collection: () => ({}) } as unknown as any, 'user');

describe('Banners service', () => {
	before(() => {
		mockModel('Banners', bannersModel);
		mockModel('BannersDismiss', bannerDismissModel);
		mockModel('Users', userModel);
	});

	afterEach(() => sinon.restore());

	it('should be defined', () => {
		const service = new BannerService();

		expect(service).to.be.an('object');
	});

	describe('getBannersForUser', () => {
		const FAKE_BANNER: IBanner = {
			_id: 'fake-id',
			view: {
				appId: 'fake-app-id',
				viewId: 'fake-view-id',
			},
		} as IBanner;

		const A_SECOND_FAKE_BANNER: IBanner = {
			_id: 'fake-id-2',
			surface: 'modal',
			view: {},
		} as IBanner;

		it('should return the banners a user has access to', async () => {
			const service = new BannerService();
			const findActiveByRoleOrIdMock = sinon.replace(
				bannersModel,
				'findActiveByRoleOrId',
				sinon.fake.returns(findCursorFactory<IBanner>([FAKE_BANNER])),
			);
			const findByUserIdAndBannerIdMock = sinon.replace(
				bannerDismissModel,
				'findByUserIdAndBannerId',
				sinon.fake.returns(findCursorFactory<Pick<IBannerDismiss, 'bannerId'>>([])),
			);

			sinon.replace(userModel, 'findOneById', sinon.fake.returns(Promise.resolve({})));
			const banners = await service.getBannersForUser('a-fake-id', BannerPlatform.Web);

			expect(findActiveByRoleOrIdMock.callCount).to.be.equal(1);
			expect(findByUserIdAndBannerIdMock.callCount).to.be.equal(1);

			expect(banners).to.be.an('array');
			expect(banners).to.have.lengthOf(1);
			expect(banners[0].view.viewId).to.be.equal(FAKE_BANNER.view.viewId);
			expect(banners[0].surface).to.be.equal('banner');
		});

		it('should return all the banners that were not dismissed', async () => {
			const service = new BannerService();
			const findActiveByRoleOrIdMock = sinon.replace(
				bannersModel,
				'findActiveByRoleOrId',
				sinon.fake.returns(findCursorFactory<IBanner>([FAKE_BANNER])),
			);
			const findByUserIdAndBannerIdMock = sinon.replace(
				bannerDismissModel,
				'findByUserIdAndBannerId',
				sinon.fake.returns(findCursorFactory<Pick<IBannerDismiss, 'bannerId'>>([{ bannerId: FAKE_BANNER._id }])),
			);

			sinon.replace(userModel, 'findOneById', sinon.fake.returns(Promise.resolve({})));

			const banners = await service.getBannersForUser('a-fake-id', BannerPlatform.Web);

			expect(findActiveByRoleOrIdMock.callCount).to.be.equal(1);
			expect(findByUserIdAndBannerIdMock.callCount).to.be.equal(1);

			expect(banners).to.be.an('array');
			expect(banners).to.have.lengthOf(0);
		});

		it('should use the _id as viewId if not set', async () => {
			const service = new BannerService();
			const findActiveByRoleOrIdMock = sinon.replace(
				bannersModel,
				'findActiveByRoleOrId',
				sinon.fake.returns(findCursorFactory<IBanner>([A_SECOND_FAKE_BANNER])),
			);
			const findByUserIdAndBannerIdMock = sinon.replace(
				bannerDismissModel,
				'findByUserIdAndBannerId',
				sinon.fake.returns(findCursorFactory<Pick<IBannerDismiss, 'bannerId'>>([])),
			);

			sinon.replace(userModel, 'findOneById', sinon.fake.returns(Promise.resolve({})));

			const banners = await service.getBannersForUser('a-fake-id', BannerPlatform.Web);

			expect(findActiveByRoleOrIdMock.callCount).to.be.equal(1);
			expect(findByUserIdAndBannerIdMock.callCount).to.be.equal(1);

			expect(banners).to.be.an('array');
			expect(banners).to.have.lengthOf(1);
			expect(banners[0].view.viewId).to.be.equal(A_SECOND_FAKE_BANNER._id);
			expect(banners[0].surface).to.be.equal('modal');
		});
	});

	describe('create', () => {
		const HOUR = 60 * 60 * 1000;
		// one clock reading, so that building the same announcement twice gives the same dates
		const now = Date.now();

		const buildAnnouncement = (overrides: Partial<IBanner> = {}): IBanner =>
			({
				_id: 'announcement-id',
				platform: [BannerPlatform.Web, BannerPlatform.Mobile],
				createdAt: new Date(now - 2 * HOUR),
				startAt: new Date(now - HOUR),
				expireAt: new Date(now + 48 * HOUR),
				roles: ['admin'],
				createdBy: 'cloud',
				surface: 'banner',
				view: {
					appId: 'cloud-announcements-core',
					viewId: 'announcement-id',
					blocks: [{ type: 'section', text: { type: 'plain_text', text: 'Mobile notification limit reached' } }],
				},
				...overrides,
			}) as IBanner;

		// The stored banner as the model leaves it after a write: activated, with the fields of the write on top
		const setUp = (stored: IBanner | null) => {
			let current = stored && structuredClone(stored);
			const findOneById = sinon.stub(bannersModel, 'findOneById').callsFake(async () => current && structuredClone(current));
			const createOrUpdate = sinon.replace(
				bannersModel,
				'createOrUpdate',
				sinon.fake(async (banner: IBanner) => {
					current = { ...current, active: true, ...structuredClone(banner), _updatedAt: new Date() };
					return { modifiedCount: 1 };
				}),
			);
			const clearPendingNotification = sinon
				.stub(bannersModel, 'clearPendingNotification')
				.callsFake(async (bannerId, pendingNotificationId) => {
					if (current?._id === bannerId && current.pendingNotificationId === pendingNotificationId) {
						current.pendingNotificationId = null;
					}
					return { modifiedCount: 1 };
				});
			const service = new BannerService();
			const sendToUsers = sinon.stub(service, 'sendToUsers').resolves(true);
			return { service, findOneById, createOrUpdate, clearPendingNotification, sendToUsers };
		};

		it('should store and announce a new banner', async () => {
			const { service, createOrUpdate, sendToUsers } = setUp(null);

			await service.create(buildAnnouncement());

			expect(createOrUpdate.callCount).to.be.equal(1);
			expect(sendToUsers.callCount).to.be.equal(1);
		});

		it('should neither store nor announce a banner that is sent again unchanged', async () => {
			const { service, createOrUpdate, sendToUsers } = setUp(null);
			const first = await service.create(buildAnnouncement());

			const second = await service.create(buildAnnouncement());
			const third = await service.create(buildAnnouncement());

			expect(createOrUpdate.callCount).to.be.equal(1);
			expect(sendToUsers.callCount).to.be.equal(1);
			expect(second).to.deep.equal(first);
			expect(third).to.deep.equal(first);
		});

		it('should announce an unchanged legacy banner once to recover any notification missed before upgrading', async () => {
			const stored = { ...buildAnnouncement(), active: true, _updatedAt: new Date() };
			const { service, createOrUpdate, clearPendingNotification, sendToUsers } = setUp(stored);

			const first = await service.create(buildAnnouncement());
			const second = await service.create(buildAnnouncement());

			expect(createOrUpdate.calledOnce).to.be.true;
			expect(sendToUsers.calledOnce).to.be.true;
			expect(clearPendingNotification.calledOnce).to.be.true;
			expect(second).to.deep.equal(first);
			expect(second).to.not.have.property('pendingNotificationId');
		});

		it('should retry announcing an unchanged banner when the lookup after storing it failed', async () => {
			const { service, findOneById, createOrUpdate, clearPendingNotification, sendToUsers } = setUp(null);
			findOneById.onSecondCall().rejects(new Error('lookup failed'));

			await expect(service.create(buildAnnouncement())).to.be.rejectedWith('lookup failed');
			expect(sendToUsers.called).to.be.false;
			expect(clearPendingNotification.called).to.be.false;

			const retryService = new BannerService();
			const retryNotification = sinon.stub(retryService, 'sendToUsers').resolves(true);
			await retryService.create(buildAnnouncement());
			await retryService.create(buildAnnouncement());

			expect(createOrUpdate.callCount).to.be.equal(2);
			expect(retryNotification.calledOnce).to.be.true;
			expect(clearPendingNotification.calledOnce).to.be.true;
			expect(clearPendingNotification.firstCall.args).to.deep.equal([
				'announcement-id',
				createOrUpdate.secondCall.args[0].pendingNotificationId,
			]);
		});

		it('should leave a concurrent disable notification pending when create reads the disabled banner', async () => {
			const { service, findOneById, clearPendingNotification, sendToUsers } = setUp(null);
			findOneById.onSecondCall().resolves({ ...buildAnnouncement(), active: false, pendingNotificationId: 'disable-notification' });

			await service.create(buildAnnouncement());

			expect(sendToUsers.called).to.be.false;
			expect(clearPendingNotification.called).to.be.false;
		});

		it('should retry announcing an unchanged banner when sending its notification failed', async () => {
			const { service, createOrUpdate, clearPendingNotification, sendToUsers } = setUp(null);
			const err = new Error('notification failed');
			sendToUsers.onFirstCall().rejects(err);
			const log = sinon.stub(SystemLogger, 'error');

			const banner = await service.create(buildAnnouncement());
			expect(banner._id).to.be.equal('announcement-id');
			expect(clearPendingNotification.called).to.be.false;
			expect(log.calledOnce).to.be.true;
			expect(log.calledWithMatch({ bannerId: 'announcement-id', err })).to.be.true;

			await service.create(buildAnnouncement());
			await service.create(buildAnnouncement());

			expect(createOrUpdate.callCount).to.be.equal(2);
			expect(sendToUsers.callCount).to.be.equal(2);
			expect(clearPendingNotification.calledOnce).to.be.true;
		});

		it('should return the stored banner and retry on the next sync if recording notification completion fails', async () => {
			const { service, createOrUpdate, clearPendingNotification, sendToUsers } = setUp(null);
			clearPendingNotification.onFirstCall().rejects(new Error('completion write failed'));
			sinon.stub(SystemLogger, 'error');

			const banner = await service.create(buildAnnouncement());
			expect(banner._id).to.be.equal('announcement-id');
			await service.create(buildAnnouncement());
			await service.create(buildAnnouncement());

			expect(createOrUpdate.callCount).to.be.equal(2);
			expect(sendToUsers.callCount).to.be.equal(2);
			expect(clearPendingNotification.callCount).to.be.equal(2);
		});

		it('should return a newly generated banner ID even when its notification fails', async () => {
			const { service, createOrUpdate, clearPendingNotification, sendToUsers } = setUp(null);
			sendToUsers.rejects(new Error('notification failed'));
			sinon.stub(SystemLogger, 'error');
			const { _id, ...doc } = buildAnnouncement();

			const banner = await service.create(doc);

			expect(banner._id).to.be.a('string').and.not.equal(_id);
			expect(banner._id).to.be.equal(createOrUpdate.firstCall.args[0]._id);
			expect(clearPendingNotification.called).to.be.false;
		});

		it('should store and announce a banner whose content changed', async () => {
			const { service, createOrUpdate, sendToUsers } = setUp(null);
			await service.create(buildAnnouncement());

			await service.create(buildAnnouncement({ expireAt: new Date(now + 72 * HOUR) }));

			expect(createOrUpdate.callCount).to.be.equal(2);
			expect(sendToUsers.callCount).to.be.equal(2);
		});

		it('should store and announce a disabled banner that is sent again', async () => {
			const stored = {
				...buildAnnouncement(),
				active: false,
				inactivedAt: new Date(),
				_updatedAt: new Date(),
				pendingNotificationId: null,
			};
			const { service, createOrUpdate, sendToUsers } = setUp(stored);

			await service.create(buildAnnouncement());

			expect(createOrUpdate.callCount).to.be.equal(1);
			expect(sendToUsers.callCount).to.be.equal(1);
		});

		it('should store and announce a banner that started since it was stored', async () => {
			const stored = { ...buildAnnouncement(), active: true, _updatedAt: new Date(now - 2 * HOUR), pendingNotificationId: null };
			const { service, createOrUpdate, sendToUsers } = setUp(stored);

			await service.create(buildAnnouncement());

			expect(createOrUpdate.callCount).to.be.equal(1);
			expect(sendToUsers.callCount).to.be.equal(1);
		});

		it('should not announce again a banner that has not started yet', async () => {
			const scheduled = buildAnnouncement({ startAt: new Date(now + HOUR) });
			const stored = { ...scheduled, active: true, _updatedAt: new Date(now - HOUR), pendingNotificationId: null };
			const { service, createOrUpdate, sendToUsers } = setUp(stored);

			await service.create(buildAnnouncement({ startAt: scheduled.startAt }));

			expect(createOrUpdate.callCount).to.be.equal(0);
			expect(sendToUsers.callCount).to.be.equal(0);
		});

		// An expired banner must still reach the model, which rejects it
		it('should still try to store an unchanged banner that has expired', async () => {
			const expired = buildAnnouncement({ startAt: new Date(now - 50 * HOUR), expireAt: new Date(now - HOUR) });
			const stored = { ...expired, active: true, _updatedAt: new Date(now - 49 * HOUR), pendingNotificationId: null };
			const { service, createOrUpdate } = setUp(stored);

			await service.create(buildAnnouncement({ startAt: expired.startAt, expireAt: expired.expireAt }));

			expect(createOrUpdate.callCount).to.be.equal(1);
		});
	});

	describe('disable', () => {
		const setUp = (stored: { active: boolean; pendingNotificationId?: string | null } | null) => {
			const disable = sinon.stub(bannersModel, 'disable').callsFake(async (_bannerId, pendingNotificationId) => {
				if (!stored?.active) {
					return { modifiedCount: 0 };
				}
				stored.active = false;
				stored.pendingNotificationId = pendingNotificationId;
				return { modifiedCount: 1 };
			});
			sinon.stub(bannersModel, 'findOneById').callsFake(async () => stored && structuredClone(stored));
			const clearPendingNotification = sinon
				.stub(bannersModel, 'clearPendingNotification')
				.callsFake(async (_bannerId, pendingNotificationId) => {
					if (stored && stored.pendingNotificationId === pendingNotificationId) {
						stored.pendingNotificationId = null;
					}
					return { modifiedCount: 1 };
				});
			const broadcast = sinon.stub(api, 'broadcastAndWait').resolves();
			return { disable, clearPendingNotification, broadcast };
		};

		it('should announce a banner it disabled', async () => {
			const { broadcast, clearPendingNotification } = setUp({ active: true, pendingNotificationId: null });

			const result = await new BannerService().disable('announcement-id');

			expect(result).to.be.true;
			expect(broadcast.calledOnceWith('banner.disabled', 'announcement-id')).to.be.true;
			expect(clearPendingNotification.calledOnce).to.be.true;
		});

		it('should not announce a banner that was already disabled', async () => {
			const { broadcast } = setUp({ active: false, pendingNotificationId: null });

			const result = await new BannerService().disable('announcement-id');

			expect(result).to.be.false;
			expect(broadcast.callCount).to.be.equal(0);
		});

		it('should retry a failed disable publication and skip further identical disables after success', async () => {
			const stored = { active: true, pendingNotificationId: null };
			const { disable, broadcast, clearPendingNotification } = setUp(stored);
			broadcast.onFirstCall().rejects(new Error('cluster publication failed'));
			sinon.stub(SystemLogger, 'error');

			const service = new BannerService();
			expect(await service.disable('announcement-id')).to.be.true;
			expect(stored.active).to.be.false;
			expect(stored.pendingNotificationId).to.be.a('string');
			expect(clearPendingNotification.called).to.be.false;
			const pendingNotificationId = disable.firstCall.args[1];

			expect(await new BannerService().disable('announcement-id')).to.be.true;
			expect(await new BannerService().disable('announcement-id')).to.be.false;
			expect(broadcast.callCount).to.be.equal(2);
			expect(clearPendingNotification.calledOnceWith('announcement-id', pendingNotificationId)).to.be.true;
		});

		it('should announce an already-disabled legacy banner once', async () => {
			const { broadcast, clearPendingNotification } = setUp({ active: false });
			const service = new BannerService();

			expect(await service.disable('announcement-id')).to.be.true;
			expect(await service.disable('announcement-id')).to.be.false;
			expect(broadcast.calledOnce).to.be.true;
			expect(clearPendingNotification.calledOnceWith('announcement-id', undefined)).to.be.true;
		});

		it('should not broadcast a disable for an unknown banner', async () => {
			const { broadcast } = setUp(null);

			expect(await new BannerService().disable('unknown-id')).to.be.false;
			expect(broadcast.called).to.be.false;
		});
	});

	describe('removeExpired', () => {
		const withTransaction = sinon.fake(async (callback: () => Promise<void>) => callback());
		const session = { withTransaction };

		before(() => {
			mockDatabase({
				client: { withSession: async (callback: (transactionSession: typeof session) => Promise<void>) => callback(session) },
			});
		});

		it('should select and delete the expired banners and their dismissals in the same transaction', async () => {
			const date = new Date();
			const findExpired = sinon.replace(
				bannersModel,
				'findByCreatorExpiredBefore',
				sinon.fake.returns(findCursorFactory<Pick<IBanner, '_id'>>([{ _id: 'expired-1' }, { _id: 'expired-2' }])),
			);
			const removeDismissals = sinon.replace(bannerDismissModel, 'removeByBannerIds', sinon.fake.resolves({ deletedCount: 3 }));
			const removeBanners = sinon.replace(bannersModel, 'removeByCreatorExpiredBefore', sinon.fake.resolves({ deletedCount: 2 }));

			await new BannerService().removeExpired('cloud', date);

			expect(withTransaction.calledOnce).to.be.true;
			expect(findExpired.calledOnceWith('cloud', date, { projection: { _id: 1 }, session })).to.be.true;
			expect(removeDismissals.calledOnceWith(['expired-1', 'expired-2'], { session })).to.be.true;
			expect(removeBanners.calledOnceWith('cloud', date, { session })).to.be.true;
			expect(removeDismissals.calledBefore(removeBanners)).to.be.true;
		});

		it('should delete nothing when no banner expired', async () => {
			sinon.replace(bannersModel, 'findByCreatorExpiredBefore', sinon.fake.returns(findCursorFactory<Pick<IBanner, '_id'>>([])));
			const removeDismissals = sinon.replace(bannerDismissModel, 'removeByBannerIds', sinon.fake.resolves({ deletedCount: 0 }));
			const removeBanners = sinon.replace(bannersModel, 'removeByCreatorExpiredBefore', sinon.fake.resolves({ deletedCount: 0 }));

			await new BannerService().removeExpired('cloud', new Date());

			expect(removeDismissals.callCount).to.be.equal(0);
			expect(removeBanners.callCount).to.be.equal(0);
		});

		it('should let a failed banner deletion abort the transaction', async () => {
			sinon.replace(bannersModel, 'findByCreatorExpiredBefore', sinon.fake.returns(findCursorFactory([{ _id: 'expired-1' }])));
			sinon.replace(bannerDismissModel, 'removeByBannerIds', sinon.fake.resolves({ deletedCount: 1 }));
			sinon.replace(bannersModel, 'removeByCreatorExpiredBefore', sinon.fake.rejects(new Error('banner deletion failed')));

			await expect(new BannerService().removeExpired('cloud', new Date())).to.be.rejectedWith('banner deletion failed');
		});
	});
});
