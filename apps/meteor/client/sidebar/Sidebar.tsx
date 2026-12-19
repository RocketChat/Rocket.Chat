import { Sidebar as FuselageSidebar } from '@rocket.chat/fuselage';
import { FeaturePreview, FeaturePreviewOff, FeaturePreviewOn } from '@rocket.chat/ui-client';
import { useEmbedding, useLayout, useUserPreference } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import DraftsPanel from './DraftsPanel';
import SidebarFooter from './footer';
import { useSidebarRailSection } from './hooks/useSidebarRailSection';
import Inbox from './Inbox';
import OmnichannelPanel from './OmnichannelPanel';
import SidebarRoomList from './RoomList';
import BannerSection from './sections/BannerSection';
import NowPlayingSection from './sections/NowPlayingSection';
import TeamsPanel from './TeamsPanel';

const Sidebar = () => {
	const { t } = useTranslation();
	const sidebarViewMode = useUserPreference<string>('sidebarViewMode');
	const sidebarHideAvatar = !useUserPreference('sidebarDisplayAvatar');
	const {
		sidebar: { shouldToggle },
	} = useLayout();
	const { section } = useSidebarRailSection();
	const { isEmbedded } = useEmbedding();

	return (
		<FuselageSidebar
			aria-label={t('Sidebar')}
			className={[
				'rcx-sidebar--main',
				'sidebar-region-item',
				sidebarViewMode && `rcx-sidebar--${sidebarViewMode}`,
				sidebarHideAvatar && 'rcx-sidebar--hide-avatar',
			]
				.filter(Boolean)
				.join(' ')}
		>
			<BannerSection />
			<FeaturePreview feature='sidebarRail' disabled={shouldToggle || isEmbedded}>
				<FeaturePreviewOn>
					{section === 'teams' && <TeamsPanel />}
					{section === 'omnichannel' && <OmnichannelPanel />}
					{section === 'drafts' && <DraftsPanel />}
					{section === 'inbox' && <Inbox />}
				</FeaturePreviewOn>
				<FeaturePreviewOff>
					<SidebarRoomList />
				</FeaturePreviewOff>
			</FeaturePreview>
			<NowPlayingSection />
			<SidebarFooter />
		</FuselageSidebar>
	);
};

export default memo(Sidebar);
