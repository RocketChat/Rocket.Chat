import { useLanguage } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getActivityFilterLabel } from '../categories/hooks/useActivityFilterItems';
import type { SidebarRoomListGroup } from './useRoomList';

type PendingChoice = { groupKey: string; activityFilterHours: number | undefined };

/**
 * Words the outcome of choosing an activity filter for a status region. The menu closes and the list changes
 * without moving focus, so nothing else tells a screen reader user what happened. Only a choice made here is
 * announced, once the groups reflect it; a filter that changes on its own (from another device) stays quiet.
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
