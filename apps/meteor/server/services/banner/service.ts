import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import { api, ServiceClassInternal } from '@rocket.chat/core-services';
import type { IBannerService } from '@rocket.chat/core-services';
import type { BannerPlatform, IBanner, IBannerDismiss, Optional, IUser } from '@rocket.chat/core-typings';
import { Banners, BannersDismiss, getMongoClient, Users } from '@rocket.chat/models';

import { SystemLogger } from '../../lib/logger/system';
import { notifyOnUserChange } from '../../lib/notifyListener';

/**
 * Whether notification has completed, the banner hasn't expired or started since the last write,
 * and every field of `doc` already has the same value.
 */
const isAlreadyAnnounced = (stored: IBanner, doc: Optional<IBanner, '_id' | '_updatedAt'>, now: Date): boolean => {
	const startedSinceLastWrite = stored._updatedAt < stored.startAt && stored.startAt <= now;
	if (stored.pendingNotificationId !== null || stored.expireAt < now || startedSinceLastWrite) {
		return false;
	}

	// the write activates the banner unless `doc` says otherwise
	return Object.entries({ active: true, ...doc }).every(
		([key, value]) => key === '_id' || key === '_updatedAt' || isDeepStrictEqual(stored[key as keyof IBanner], value),
	);
};

const completeNotification = async (bannerId: string, pendingNotificationId: string | undefined, dispatch: () => Promise<unknown>) => {
	try {
		await dispatch();
		await Banners.clearPendingNotification(bannerId, pendingNotificationId);
	} catch (err) {
		SystemLogger.error({ msg: 'Failed to complete banner notification', bannerId, err });
	}
};

export class BannerService extends ServiceClassInternal implements IBannerService {
	protected name = 'banner';

	async getById(bannerId: string): Promise<null | IBanner> {
		return Banners.findOneById(bannerId, { projection: { pendingNotificationId: 0 } });
	}

	async discardDismissal(bannerId: string): Promise<boolean> {
		const result = await this.getById(bannerId);

		if (!result) {
			return false;
		}

		const { _id, ...banner } = result;

		const snapshot = await this.create({ ...banner, snapshot: _id, active: false }); // create a snapshot

		await BannersDismiss.updateMany({ bannerId }, { $set: { bannerId: snapshot._id } });
		return true;
	}

	async create(doc: Optional<IBanner, '_id' | '_updatedAt'>): Promise<IBanner> {
		const bannerId = doc._id || randomUUID();

		doc.view.appId = doc.view.appId ?? 'banner-core';
		doc.view.viewId = bannerId;

		const stored = doc._id ? await Banners.findOneById(bannerId) : null;
		if (stored && isAlreadyAnnounced(stored, doc, new Date())) {
			const { pendingNotificationId: _pendingNotificationId, ...banner } = stored;
			return banner;
		}

		const pendingNotificationId = randomUUID();
		await Banners.createOrUpdate({
			...doc,
			_id: bannerId,
			pendingNotificationId,
		});

		const storedBanner = await Banners.findOneById(bannerId);
		if (!storedBanner) {
			throw new Error('error-creating-banner');
		}

		const { pendingNotificationId: storedNotificationId, ...banner } = storedBanner;
		// A concurrent write owns its notification, including a disable that superseded this create.
		if (storedNotificationId === pendingNotificationId) {
			await completeNotification(bannerId, pendingNotificationId, () => this.sendToUsers(banner));
		}

		return banner;
	}

	async getBannersForUser(userId: string, platform: BannerPlatform, bannerId?: string): Promise<IBanner[]> {
		const user = await Users.findOneById<Pick<IUser, 'roles'>>(userId, {
			projection: { roles: 1 },
		});

		const { roles } = user || { roles: [] };

		const banners = await Banners.findActiveByRoleOrId(roles, platform, bannerId, { projection: { pendingNotificationId: 0 } }).toArray();

		const bannerIds = banners.map(({ _id }) => _id);

		const result = await BannersDismiss.findByUserIdAndBannerId<Pick<IBannerDismiss, 'bannerId'>>(userId, bannerIds, {
			projection: { bannerId: 1, _id: 0 },
		}).toArray();

		const dismissed = new Set(result.map(({ bannerId }) => bannerId));

		return banners
			.filter((banner) => !dismissed.has(banner._id))
			.map((banner) => ({
				...banner,
				view: {
					...banner.view,
					// All modern banners should have a viewId, but we have old banners that were created without it
					// such as the seatsTaken banner. In this case, we use the bannerId as the viewId
					viewId: banner.view.viewId || banner._id,
				},
				// add surface to legacy banners
				surface: !banner.surface ? 'banner' : banner.surface,
			}));
	}

	async dismiss(userId: string, bannerId: string): Promise<boolean> {
		if (!userId || !bannerId) {
			throw new Error('Invalid params');
		}

		const banner = await Banners.findOneById(bannerId);
		if (!banner) {
			const { matchedCount } = await Users.setBannerReadById(userId, bannerId);

			if (!matchedCount) {
				throw new Error('Banner not found');
			}

			void notifyOnUserChange({
				id: userId,
				clientAction: 'updated',
				diff: {
					[`banners.${bannerId}.read`]: true,
				},
			});

			return true;
		}

		const user = await Users.findOneById<Pick<IUser, 'username' | '_id'>>(userId, {
			projection: { username: 1 },
		});
		if (!user) {
			throw new Error('User not found');
		}

		const dismissedBy = {
			_id: user._id,
			username: user.username,
		};

		const today = new Date();

		const doc = {
			userId,
			bannerId,
			dismissedBy,
			dismissedAt: today,
			_updatedAt: today,
		};

		await BannersDismiss.insertOne(doc);

		return true;
	}

	async disable(bannerId: string): Promise<boolean> {
		let pendingNotificationId: string | undefined = randomUUID();
		const { modifiedCount } = await Banners.disable(bannerId, pendingNotificationId);
		if (!modifiedCount) {
			const stored = await Banners.findOneById(bannerId);
			if (stored?.active !== false || stored.pendingNotificationId === null) {
				return false;
			}
			pendingNotificationId = stored.pendingNotificationId;
		}

		await completeNotification(bannerId, pendingNotificationId, () => api.broadcastAndWait('banner.disabled', bannerId));
		return true;
	}

	async removeExpired(createdBy: Extract<IBanner['createdBy'], string>, date: Date): Promise<void> {
		await getMongoClient().withSession((session) =>
			session.withTransaction(async () => {
				const bannerIds = await Banners.findByCreatorExpiredBefore(createdBy, date, { projection: { _id: 1 }, session })
					.map(({ _id }) => _id)
					.toArray();

				if (!bannerIds.length) {
					return;
				}

				// A concurrent renewal must roll back the dismissal deletion along with the banner deletion.
				await BannersDismiss.removeByBannerIds(bannerIds, { session });
				await Banners.removeByCreatorExpiredBefore(createdBy, date, { session });
			}),
		);
	}

	async enable(bannerId: string, doc: Partial<Omit<IBanner, '_id'>> = {}): Promise<boolean> {
		const result = await this.getById(bannerId);

		if (!result) {
			return false;
		}

		const { _id, ...banner } = result;

		const newBanner = { ...banner, ...doc, active: true };
		const pendingNotificationId = randomUUID();

		await Banners.updateOne({ _id }, { $set: { ...newBanner, pendingNotificationId } }); // reenable the banner

		void completeNotification(bannerId, pendingNotificationId, () => this.sendToUsers({ _id, ...newBanner }));

		return true;
	}

	async sendToUsers(banner: IBanner): Promise<boolean> {
		if (!banner.active) {
			return false;
		}

		// no roles set, so it should be sent to all users
		if (!banner.roles?.length) {
			await api.broadcastAndWait('banner.enabled', banner._id);
			return true;
		}

		const total = await Users.countActiveUsersInRoles(banner.roles);

		// if more than 100 users should receive the banner, send it to all users
		if (total > 100) {
			await api.broadcastAndWait('banner.enabled', banner._id);
			return true;
		}

		const users = await Users.findActiveUsersInRoles(banner.roles, { projection: { _id: 1 } }).toArray();
		await Promise.all(users.map((user) => api.broadcastAndWait('banner.user', user._id, banner)));

		return true;
	}
}
