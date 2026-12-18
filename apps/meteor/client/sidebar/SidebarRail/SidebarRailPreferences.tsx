import { NavBarItem } from '@rocket.chat/fuselage';
import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

import DisplayMenu from '../../navbar/NavBarPagesGroup/DisplayMenu';

type SidebarRailPreferencesProps = Omit<HTMLAttributes<HTMLElement>, 'is'>;

const SidebarRailPreferences = ({ className }: SidebarRailPreferencesProps) => {
	const { t } = useTranslation();

	return <DisplayMenu is={NavBarItem} placement='bottom-end' title={t('Sidebar_preferences')} className={className} />;
};

export default SidebarRailPreferences;
