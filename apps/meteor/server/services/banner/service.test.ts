import { afterEach, before, describe, it } from 'node:test';

import { BannerPlatform } from '@rocket.chat/core-typings';
import type { IBanner, IBannerDismiss } from '@rocket.chat/core-typings';
import { BaseRaw } from '@rocket.chat/models';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import type { FindCursor, FindOptions, UpdateResult } from 'mongodb';
import sinon from 'sinon';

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

	createOrUpdate(_banner: IBanner): Promise<UpdateResult> {
		return Promise.resolve({} as UpdateResult);
	}
}

class BannerDismissModel extends BaseRaw<any> {
	findByUserIdAndBannerId(): FindCursor<Pick<IBannerDismiss, 'bannerId'>> {
		return {} as unknown as FindCursor<Pick<IBannerDismiss, 'bannerId'>>;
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
		it('should give the action elements the appId and blockId of their block, with a stable blockId when the block has none', async () => {
			const service = new BannerService();
			const createOrUpdateMock = sinon.replace(bannersModel, 'createOrUpdate', sinon.fake.resolves({} as UpdateResult));
			sinon.replace(bannersModel, 'findOneById', sinon.fake.resolves({ _id: 'pro_trial_active' }));

			await service.create({
				_id: 'pro_trial_active',
				view: {
					appId: 'cloud-announcements-core',
					blocks: [
						{
							type: 'actions',
							blockId: 'pro_trial_active_block',
							elements: [{ type: 'button', actionId: 'details', text: { type: 'plain_text', text: 'See details' } }],
						},
						{
							type: 'section',
							text: { type: 'mrkdwn', text: 'Trial' },
							accessory: { type: 'button', actionId: 'upgrade', text: { type: 'plain_text', text: 'Upgrade' } },
						},
						{
							type: 'input',
							label: { type: 'plain_text', text: 'Email' },
							element: { type: 'plain_text_input', actionId: 'email' },
						},
					],
				},
			} as unknown as IBanner);

			const { view } = createOrUpdateMock.firstCall.args[0];
			expect(view.blocks[0].elements[0]).to.include({ appId: 'cloud-announcements-core', blockId: 'pro_trial_active_block' });
			expect(view.blocks[1].accessory).to.include({ appId: 'cloud-announcements-core', blockId: 'pro_trial_active-1' });
			expect(view.blocks[2].element).to.include({ appId: 'cloud-announcements-core', blockId: 'pro_trial_active-2' });
		});
	});
});
