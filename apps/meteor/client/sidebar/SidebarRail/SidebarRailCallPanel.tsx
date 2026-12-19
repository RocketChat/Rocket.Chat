import { Box, Sidepanel } from '@rocket.chat/fuselage';
import { FeaturePreview, FeaturePreviewOn, FeaturePreviewOff, useEmbeddedLayout } from '@rocket.chat/ui-client';
import { useLayout } from '@rocket.chat/ui-contexts';
import { InlineMediaCallWidget } from '@rocket.chat/ui-voip/views';
import { useTranslation } from 'react-i18next';

import SidebarPortal from '../../portals/SidebarPortal';

const SidebarRailCallPanel = () => {
	const { t } = useTranslation();
	const { isMobile } = useLayout();
	const embeddedLayout = useEmbeddedLayout();

	return (
		<FeaturePreview feature='sidebarRail' disabled={embeddedLayout || isMobile}>
			<FeaturePreviewOn>
				<SidebarPortal>
					<Sidepanel className='rcx-sidebar__fixed-width' role='complementary' aria-label={t('Calls')}>
						<Box padding={16}>
							<InlineMediaCallWidget />
						</Box>
					</Sidepanel>
				</SidebarPortal>
			</FeaturePreviewOn>
			<FeaturePreviewOff>{null}</FeaturePreviewOff>
		</FeaturePreview>
	);
};

export default SidebarRailCallPanel;
