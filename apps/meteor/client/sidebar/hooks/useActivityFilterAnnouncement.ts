import { useLanguage } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getActivityFilterLabel } from '../categories/hooks/useActivityFilterItems';
import type { SidebarRoomListGroup } from './useRoomList';

type PendingChoice = { groupKey: string; activityFilterHours: number | undefined };

/**
 * Words the outcome of an activity filter chosen here, for a status region: focus doesn't move, so nothing else
 * tells a screen reader user. A filter changed elsewhere (another device) stays quiet.
 */
export const useActivityFilterAnnouncement = (groups: SidebarRoomListGroup[]) => {
	const { t } = useTranslation();
	const language = useLanguage();
	const [pending, setPending] = useState<PendingChoice>();
	const [{ announcement, announcementKey }, setAnnouncement] = useState({ announcement: '', announcementKey: 0 });

	const announceActivityFilter = useCallback(
		(groupKey: string, activityFilterHours: number | undefined) => setPending({ groupKey, activityFilterHours }),
		[],
	);

	useEffect(() => {
		if (!pending) {
			return;
		}
		const group = groups.find(({ key }) => key === pending.groupKey);
		if (!group || group.activityFilterHours !== pending.activityFilterHours) {
			return;
		}
		setPending(undefined);
		const title = group.translateTitle ? t(group.title) : group.title;
		setAnnouncement((previous) => ({
			announcement: group.activityFilterHours
				? t('Inactive_rooms_hidden_in_group', {
						count: group.inactiveCount,
						group: title,
						filter: getActivityFilterLabel(t, language, group.activityFilterHours),
					})
				: t('Activity_filter_cleared_in_group', { group: title }),
			announcementKey: previous.announcementKey + 1,
		}));
	}, [groups, pending, t, language]);

	return { announcement, announcementKey, announceActivityFilter };
};
