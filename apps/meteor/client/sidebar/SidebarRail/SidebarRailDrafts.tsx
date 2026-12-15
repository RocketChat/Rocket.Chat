import { Badge, NavBarItem } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useLayout, useRouter } from '@rocket.chat/ui-contexts';
import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

import { useDrafts } from '../DraftsPanel/useDrafts';
import { useSidebarRailSection } from '../hooks/useSidebarRailSection';

type SidebarRailDraftsProps = Omit<HTMLAttributes<HTMLElement>, 'is' | 'color'>;

const SidebarRailDrafts = (props: SidebarRailDraftsProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const { sidebar } = useLayout();
	const { available, section, setSection } = useSidebarRailSection();
	const draftCount = useDrafts().length;
	const pressed = section === 'drafts' && !sidebar.overlayed;

	const handleClick = useStableCallback(() => {
		setSection('drafts');
		router.navigate('/home');
	});

	if (!available) {
		return null;
	}

	return (
		<NavBarItem
			{...props}
			icon='pencil'
			title={t('Drafts')}
			aria-label={draftCount > 0 ? t('Drafts_count', { count: draftCount }) : t('Drafts')}
			badge={draftCount > 0 ? <Badge variant='secondary'>{draftCount > 99 ? '99+' : draftCount}</Badge> : undefined}
			pressed={pressed}
			aria-current={pressed ? 'page' : undefined}
			onClick={handleClick}
		/>
	);
};

export default SidebarRailDrafts;
