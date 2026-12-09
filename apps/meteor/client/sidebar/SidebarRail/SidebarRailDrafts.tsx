import { Badge, NavBarItem } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useLayout, useRouter } from '@rocket.chat/ui-contexts';
import type { HTMLAttributes } from 'react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useDraftSubscriptions } from '../DraftsPanel/useDraftSubscriptions';
import { useSidebarRailSection } from '../hooks/useSidebarRailSection';
import { useUnreadDisplay } from '../hooks/useUnreadDisplay';
import { buildUnreadInfo } from '../lib/unreadRooms';

type SidebarRailDraftsProps = Omit<HTMLAttributes<HTMLElement>, 'is' | 'color'>;

const SidebarRailDrafts = (props: SidebarRailDraftsProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const { sidebar } = useLayout();
	const { available, section, setSection } = useSidebarRailSection();
	const rooms = useDraftSubscriptions();
	const unreadInfo = useMemo(() => buildUnreadInfo(rooms), [rooms]);
	const { unreadTitle, unreadVariant, showUnread, unreadCount } = useUnreadDisplay(unreadInfo);
	const pressed = section === 'drafts' && !sidebar.overlayed;
	const title = t('Drafts');

	const handleClick = useStableCallback(() => {
		setSection('drafts');
		router.navigate('/home');
	});

	if (!available) {
		return null;
	}

	return (
		<NavBarItem
			{...props}
			icon='pencil'
			title={title}
			aria-label={showUnread ? t('__unreadTitle__from__roomTitle__', { unreadTitle, roomTitle: title }) : title}
			badge={showUnread ? <Badge variant={unreadVariant}>{unreadCount.total > 99 ? '99+' : unreadCount.total}</Badge> : undefined}
			pressed={pressed}
			aria-current={pressed ? 'page' : undefined}
			onClick={handleClick}
		/>
	);
};

export default SidebarRailDrafts;
