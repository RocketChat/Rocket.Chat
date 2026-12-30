import { NPS, Banner } from '@rocket.chat/core-services';
import type { Cloud, IBanner, Optional } from '@rocket.chat/core-typings';

import { getAndCreateNpsSurvey } from '../../../services/nps/getAndCreateNpsSurvey';
import { SystemLogger } from '../../logger/system';

const DAY_MS = 24 * 60 * 60 * 1000;
// how long a client that loaded an announcement before it expired can still close it
const EXPIRED_ANNOUNCEMENT_RETENTION_MS = 7 * DAY_MS;

export const handleNpsOnWorkspaceSync = async (nps: Cloud.NpsSurveyAnnouncement) => {
	const { id: npsId, startAt, expireAt } = nps;

	await NPS.create({
		npsId,
		startAt,
		expireAt,
		createdBy: {
			_id: 'rocket.cat',
			username: 'rocket.cat',
		},
	});

	const now = new Date();

	if (startAt.getFullYear() === now.getFullYear() && startAt.getMonth() === now.getMonth() && startAt.getDate() === now.getDate()) {
		await getAndCreateNpsSurvey(npsId);
	}
};

export const handleBannerOnWorkspaceSync = async (banners: Optional<IBanner, '_updatedAt'>[]) => {
	for (const banner of banners) {
		await Banner.create(banner);
	}
};

/** Best effort: failing to clean up must not fail the sync that delivered the current announcements */
const removeExpiredAnnouncements = async () => {
	try {
		await Banner.removeExpired('cloud', new Date(Date.now() - EXPIRED_ANNOUNCEMENT_RETENTION_MS));
	} catch (err) {
		SystemLogger.error({ msg: 'Failed to remove expired cloud announcements', function: 'handleAnnouncementsOnWorkspaceSync', err });
	}
};

export const handleAnnouncementsOnWorkspaceSync = async (announcements: {
	create: Cloud.Announcement[];
	delete?: Cloud.Announcement['_id'][];
}) => {
	const { create, delete: deleteIds } = announcements;

	if (deleteIds) {
		await Promise.all(deleteIds.map((announcementId) => Banner.disable(announcementId)));
	}

	await Promise.all(
		create.map((announcement) => {
			const { view, selector } = announcement;

			return Banner.create({
				...announcement,
				...(selector?.roles ? { roles: selector.roles } : {}),
				view: {
					...view,
					appId: 'cloud-announcements-core',
				},
			});
		}),
	);

	// after the creates, so an expired announcement that Cloud renews in this sync is kept with its dismissals
	await removeExpiredAnnouncements();
};
