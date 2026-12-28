import { FocusScope } from '@react-aria/focus';
import { useLayout, useLayoutSizes } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { NAVIGATION_REGION_ID } from '../../lib/constants';
import NavigationRegionFrame from './layout/NavigationRegionFrame';
import NavigationSidebarSlot from './layout/NavigationSidebarSlot';
import NavigationSidePanelSlot from './layout/NavigationSidePanelSlot';
import Sidebar from './sidebar';
import SidePanel from './sidepanel';

const NavigationRegion = () => {
	const { t } = useTranslation();
	const {
		isTablet,
		sidebar,
		sidePanel: { displaySidePanel },
	} = useLayout();
	const { sidebar: sidebarSize } = useLayoutSizes();

	const showSideBar = !displaySidePanel || !isTablet;
	const isSidebarOpen = !sidebar.isCollapsed && isTablet;
	const hideSidePanel = sidebar.overlayed;

	return (
		<NavigationRegionFrame
			id={NAVIGATION_REGION_ID}
			overlay={isTablet}
			open={isSidebarOpen}
			onClose={() => sidebar.collapse()}
			aria-label={t('Navigation')}
		>
			{showSideBar && (
				<NavigationSidebarSlot width={sidebarSize} collapsed={Boolean(sidebar.overlayed && !isSidebarOpen)}>
					<FocusScope>
						<Sidebar />
					</FocusScope>
				</NavigationSidebarSlot>
			)}
			{displaySidePanel && (
				<NavigationSidePanelSlot hidden={hideSidePanel}>
					<FocusScope>
						<SidePanel />
					</FocusScope>
				</NavigationSidePanelSlot>
			)}
		</NavigationRegionFrame>
	);
};

export default memo(NavigationRegion);
