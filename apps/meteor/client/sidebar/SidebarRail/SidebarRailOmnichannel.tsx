import { NavBarItem } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useLayout, useRouter } from '@rocket.chat/ui-contexts';
import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

import { useSidebarRailSection } from '../hooks/useSidebarRailSection';

type SidebarRailOmnichannelProps = Omit<HTMLAttributes<HTMLElement>, 'is' | 'color'>;

const SidebarRailOmnichannel = (props: SidebarRailOmnichannelProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const { sidebar } = useLayout();
	const { available, section, setSection } = useSidebarRailSection();
	const pressed = section === 'omnichannel' && !sidebar.overlayed;

	const handleClick = useStableCallback(() => {
		setSection('omnichannel');
		router.navigate('/home');
	});

	if (!available) {
		return null;
	}

	return (
		<NavBarItem
			{...props}
			icon='headset'
			title={t('Omnichannel')}
			pressed={pressed}
			aria-current={pressed ? 'page' : undefined}
			onClick={handleClick}
		/>
	);
};

export default SidebarRailOmnichannel;
