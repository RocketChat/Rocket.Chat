import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEmbeddedLayout } from '@rocket.chat/ui-client';
import { useLayout, useSession } from '@rocket.chat/ui-contexts';
import { memo } from 'react';

import { NAVIGATION_DRAWER_ID } from '../../lib/constants';
import SidebarTogglerButton from './SidebarTogglerButton';

const SideBarToggler = () => {
	const { sidebar } = useLayout();
	const isLayoutEmbedded = useEmbeddedLayout();
	const unreadMessagesBadge = useSession('unread') as number | string | undefined;

	const toggleSidebar = useStableCallback(() => sidebar.toggle());

	return (
		<SidebarTogglerButton
			pressed={!sidebar.isCollapsed}
			controls={NAVIGATION_DRAWER_ID}
			onClick={toggleSidebar}
			badge={!isLayoutEmbedded && unreadMessagesBadge && unreadMessagesBadge}
		/>
	);
};

export default memo(SideBarToggler);
