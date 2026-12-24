import { Box, IconButton } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import SidebarTogglerBadge from './SidebarTogglerBadge';

export type SideBarTogglerButtonProps = {
	pressed?: boolean;
	badge?: ReactNode;
	/** The id of the region the button opens and closes. */
	controls?: string;
	onClick: () => void;
};

const SideBarTogglerButton = ({ pressed, badge, controls, onClick }: SideBarTogglerButtonProps) => {
	const { t } = useTranslation();

	return (
		<Box position='relative'>
			<IconButton
				title={!pressed ? t('Open_sidebar') : t('Close_sidebar')}
				icon='burger-menu'
				pressed={pressed}
				aria-controls={controls}
				size='small'
				onClick={onClick}
			/>
			{badge && <SidebarTogglerBadge>{badge}</SidebarTogglerBadge>}
		</Box>
	);
};

export default SideBarTogglerButton;
