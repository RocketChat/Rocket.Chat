import { FeaturePreview, FeaturePreviewOff, FeaturePreviewOn } from '@rocket.chat/ui-client';

import SidebarPortalV1, { type SidebarPortalProps } from './SidebarPortal';
import SidebarPortalV2 from './SidebarPortalV2';

export type { SidebarPortalProps };

const SidebarPortal = ({ fixedWidth, children }: SidebarPortalProps) => {
	return (
		<FeaturePreview feature='secondarySidebar'>
			<FeaturePreviewOff>
				<SidebarPortalV1 fixedWidth={fixedWidth}>{children}</SidebarPortalV1>
			</FeaturePreviewOff>
			<FeaturePreviewOn>
				<SidebarPortalV2>{children}</SidebarPortalV2>
			</FeaturePreviewOn>
		</FeaturePreview>
	);
};

export default SidebarPortal;
