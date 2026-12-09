import { useLocalStorage } from '@rocket.chat/fuselage-hooks';
import { useFeaturePreview } from '@rocket.chat/ui-client';
import { useLayout } from '@rocket.chat/ui-contexts';

const sections = ['inbox', 'teams', 'drafts'] as const;

type SidebarRailSection = (typeof sections)[number];

const isSidebarRailSection = (value: unknown): value is SidebarRailSection => sections.includes(value as SidebarRailSection);

export const useSidebarRailSection = () => {
	const railEnabled = useFeaturePreview('sidebarRail');
	const secondarySidebarEnabled = useFeaturePreview('secondarySidebar');
	const {
		isEmbedded,
		sidebar: { shouldToggle },
	} = useLayout();
	const [storedSection, setSection] = useLocalStorage<SidebarRailSection>('sidebarRail.section', 'inbox');

	const available = railEnabled && !secondarySidebarEnabled && !isEmbedded && !shouldToggle;
	const section: SidebarRailSection = available && isSidebarRailSection(storedSection) ? storedSection : 'inbox';

	return { available, section, setSection };
};
