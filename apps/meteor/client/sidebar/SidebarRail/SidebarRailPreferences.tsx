import { NavBarItem } from '@rocket.chat/fuselage';
import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

import DisplayMenu from '../../navbar/NavBarPagesGroup/DisplayMenu';

type SidebarRailPreferencesProps = Omit<HTMLAttributes<HTMLElement>, 'is'>;

const SidebarRailPreferences = (props: SidebarRailPreferencesProps) => {
	const { t } = useTranslation();

	return <DisplayMenu is={NavBarItem} placement='bottom-end' title={t('Sidebar_preferences')} {...props} />;
};

export default SidebarRailPreferences;
