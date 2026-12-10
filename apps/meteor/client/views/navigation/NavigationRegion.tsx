import { FocusScope } from '@react-aria/focus';
import { ModalBackdrop } from '@rocket.chat/fuselage';
import { useLayout, useLayoutSizes } from '@rocket.chat/ui-contexts';
import { memo } from 'react';

import NavigationRegionFrame from './layout/NavigationRegionFrame';
import NavigationSidePanelSlot from './layout/NavigationSidePanelSlot';
import NavigationSidebarSlot from './layout/NavigationSidebarSlot';
import Sidebar from './sidebar';
import SidePanel from './sidepanel';
import { NAVIGATION_REGION_ID } from '../../lib/constants';

const NavigationRegion = () => {
	const {
		isTablet,
		sidebar,
		sidePanel: { displaySidePanel },
	} = useLayout();
	const { sidebar: sidebarSize } = useLayoutSizes();

	const showSideBar = !displaySidePanel || !isTablet;
	const isSidebarOpen = !sidebar.isCollapsed && isTablet;
	const hideSidePanel = sidebar.overlayed || (sidebar.isCollapsed && isTablet);

	return (
		<>
			{isSidebarOpen && <ModalBackdrop contained onClick={() => sidebar.toggle()} />}
			<NavigationRegionFrame id={NAVIGATION_REGION_ID} overlay={isTablet} opened={isSidebarOpen}>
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
		</>
	);
};

export default memo(NavigationRegion);
