import { Icon, SidebarItemIcon } from '@rocket.chat/fuselage';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { getSubscriptionDraft } from '../../lib/utils/getSubscriptionDraft';

export type RoomListItemTitleIconProps = {
	room: SubscriptionWithRoom;
};

/**
 * The small marks after a room's title in the lists: a crossed bell while the room's notifications are off, and
 * a pencil while a draft waits in it. Nothing at all otherwise. Each mark is a labelled image that also describes
 * the row's link, so what it says reaches a screen reader as well as the eye. An unread row paints its marks as it
 * does its title, so they carry no highlight of their own.
 */
const RoomListItemTitleIcon = ({ room }: RoomListItemTitleIconProps) => {
	const { t } = useTranslation();
	const draft = getSubscriptionDraft(room);
	const muted = Boolean(room.disableNotifications);

	if (!draft && !muted) {
		return null;
	}

	return (
		<>
			{muted && <SidebarItemIcon icon={<Icon name='bell-off' size='x12' />} label={t('Notifications_off')} />}
			{draft && <SidebarItemIcon icon={<Icon name='pencil' size='x12' />} label={room.draft ? t('Draft') : t('Thread_draft')} />}
		</>
	);
};

export default RoomListItemTitleIcon;
