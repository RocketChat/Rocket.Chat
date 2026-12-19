import { useLocalStorage } from '@rocket.chat/fuselage-hooks';
import { useEmbeddedLayout, useFeaturePreview } from '@rocket.chat/ui-client';
import { useLayout } from '@rocket.chat/ui-contexts';

import { useOmnichannelEnabled } from '../../views/omnichannel/hooks/useOmnichannelEnabled';

const sections = ['inbox', 'teams', 'drafts', 'omnichannel'] as const;

type SidebarRailSection = (typeof sections)[number];

const isSidebarRailSection = (value: unknown): value is SidebarRailSection => sections.includes(value as SidebarRailSection);

export const useSidebarRailSection = () => {
	const railEnabled = useFeaturePreview('sidebarRail');
	const secondarySidebarEnabled = useFeaturePreview('secondarySidebar');
	const omnichannelEnabled = useOmnichannelEnabled();
	const {
		sidebar: { shouldToggle },
	} = useLayout();
	const isEmbedded = useEmbeddedLayout();
	const [storedSection, setSection] = useLocalStorage<SidebarRailSection>('sidebarRail.section', 'inbox');

	const available = railEnabled && !secondarySidebarEnabled && !isEmbedded && !shouldToggle;
	const sectionAvailable = storedSection !== 'omnichannel' || omnichannelEnabled;
	const section: SidebarRailSection = available && sectionAvailable && isSidebarRailSection(storedSection) ? storedSection : 'inbox';

	return { available, section, setSection };
};
