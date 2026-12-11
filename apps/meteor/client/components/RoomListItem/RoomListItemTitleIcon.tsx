import { Icon, SidebarItemIcon } from '@rocket.chat/fuselage';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { getSubscriptionDraft } from '../../lib/utils/getSubscriptionDraft';

export type RoomListItemTitleIconProps = {
	room: SubscriptionWithRoom;
	/** The one draft this row stands for, when it lists a draft rather than the room; `tmid` is absent for the room's own. */
	draft?: { tmid?: string };
};

/**
 * The small marks after a room's title in the lists: a crossed bell while the room's notifications are off, and
 * a pencil while a draft waits in it. Nothing at all otherwise. Each mark is a labelled image that also describes
 * the row's link, so what it says reaches a screen reader as well as the eye. An unread row paints its marks as it
 * does its title, so they carry no highlight of their own. A row that stands for one draft names that draft's kind
 * instead of looking the room's drafts up.
 */
const RoomListItemTitleIcon = ({ room, draft }: RoomListItemTitleIconProps) => {
	const { t } = useTranslation();
	const hasDraft = draft ? true : Boolean(getSubscriptionDraft(room));
	const isThreadDraft = draft ? Boolean(draft.tmid) : !room.draft;
	const muted = Boolean(room.disableNotifications);

	if (!hasDraft && !muted) {
		return null;
	}

	return (
		<>
			{muted && <SidebarItemIcon icon={<Icon name='bell-off' size='x12' />} label={t('Notifications_off')} />}
			{hasDraft && <SidebarItemIcon icon={<Icon name='pencil' size='x12' />} label={isThreadDraft ? t('Thread_draft') : t('Draft')} />}
		</>
	);
};

export default RoomListItemTitleIcon;
