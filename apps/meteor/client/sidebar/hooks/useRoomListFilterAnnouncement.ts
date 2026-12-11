import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { SidebarRoomListGroup } from './useRoomList';
import type { RoomListFilter } from '../lib/roomListFilters';

const messages: Readonly<Record<RoomListFilter, TranslationKey>> = {
	unread: 'Rooms_listed_unread',
	mentions: 'Rooms_listed_with_mentions',
	drafts: 'Rooms_listed_with_drafts',
};

type PendingChoice = { filter: RoomListFilter | undefined };

/**
 * Words the outcome of pressing a room list filter for a status region. The list changes without moving focus,
 * so nothing else tells a screen reader user how many rooms are left, or that every room is back. Only a press
 * made here is announced, once the list reflects it.
 */
export const useRoomListFilterAnnouncement = (appliedFilter: RoomListFilter | undefined, groups: SidebarRoomListGroup[]) => {
	const { t } = useTranslation();
	const [pending, setPending] = useState<PendingChoice>();
	const [announcement, setAnnouncement] = useState('');

	const announceFilter = useCallback((filter: RoomListFilter | undefined) => setPending({ filter }), []);

	useEffect(() => {
		if (!pending || pending.filter !== appliedFilter) {
			return;
		}
		setPending(undefined);
		setAnnouncement(
			appliedFilter
				? t(messages[appliedFilter], { count: groups.reduce((total, group) => total + group.rooms.length, 0) })
				: t('Room_filter_cleared'),
		);
	}, [appliedFilter, groups, pending, t]);

	return { announcement, announceFilter };
};
