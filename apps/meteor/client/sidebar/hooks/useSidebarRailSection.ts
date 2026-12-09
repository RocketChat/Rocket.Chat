import { useLocalStorage } from '@rocket.chat/fuselage-hooks';
import { useFeaturePreview } from '@rocket.chat/ui-client';
import { useLayout } from '@rocket.chat/ui-contexts';

type SidebarRailSection = 'inbox' | 'teams' | 'drafts';

export const useSidebarRailSection = () => {
	const railEnabled = useFeaturePreview('sidebarRail');
	const secondarySidebarEnabled = useFeaturePreview('secondarySidebar');
	const {
		isEmbedded,
		sidebar: { shouldToggle },
	} = useLayout();
	const [storedSection, setSection] = useLocalStorage<SidebarRailSection>('sidebarRail.section', 'inbox');

	const available = railEnabled && !secondarySidebarEnabled && !isEmbedded && !shouldToggle;
	const section: SidebarRailSection = available ? storedSection : 'inbox';

	return { available, section, setSection };
};
