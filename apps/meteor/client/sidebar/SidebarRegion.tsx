import { FocusScope } from '@react-aria/focus';
import { useLayout } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import SidebarRegionFrame from './layout/SidebarRegionFrame';
import Sidebar from './Sidebar';

type SidebarRegionProps = {
	collapsed?: boolean;
};

const SidebarRegion = ({ collapsed = false }: SidebarRegionProps) => {
	const { t } = useTranslation();
	const { sidebar } = useLayout();
	const overlay = sidebar.shouldToggle;

	return (
		<FocusScope>
			<SidebarRegionFrame
				overlay={overlay}
				open={overlay ? !sidebar.isCollapsed : !collapsed}
				onClose={() => sidebar.collapse()}
				aria-label={t('Sidebar')}
				fixedWidth={sidebar.fixedWidth}
				covered={sidebar.overlayed}
			>
				<Sidebar />
			</SidebarRegionFrame>
		</FocusScope>
	);
};

export default memo(SidebarRegion);
