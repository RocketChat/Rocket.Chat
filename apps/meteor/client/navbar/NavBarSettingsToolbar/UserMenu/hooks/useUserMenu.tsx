import type { IUser } from '@rocket.chat/core-typings';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { useLogout } from '@rocket.chat/ui-contexts';
import { useProtectMatrixLogout } from '@rocket.chat/ui-e2ee/logout/useProtectMatrixLogout';
import { useTranslation } from 'react-i18next';

import { useUserDropdownAppsActionButtons } from '../../../../hooks/useUserDropdownAppsActionButtons';
import UserMenuHeader from '../UserMenuHeader';
import { useAccountItems } from './useAccountItems';
import { useKeyboardShortcutsModalHandler } from './useKeyboardShortcutsModalHandler';
import { useStatusItems } from './useStatusItems';

export const useUserMenu = (user: IUser) => {
	const { t } = useTranslation();

	const statusItems = useStatusItems(user);
	const accountItems = useAccountItems();
	const appBoxItems = useUserDropdownAppsActionButtons();
	const handleKeyboardShortcuts = useKeyboardShortcutsModalHandler();

	const handleLogout = useProtectMatrixLogout(useLogout());

	const keyboardShortcutsItem: GenericMenuItemProps = {
		id: 'keyboardShortcuts',
		icon: 'keyboard',
		content: t('Keyboard_Shortcuts_Title'),
		onClick: handleKeyboardShortcuts,
	};

	const logoutItem: GenericMenuItemProps = {
		id: 'logout',
		icon: 'sign-out',
		content: t('Logout'),
		onClick: handleLogout,
	};

	return [
		{
			title: <UserMenuHeader user={user} />,
			items: [],
		},
		{
			title: t('Status'),
			items: statusItems,
		},
		{
			title: t('Account'),
			items: accountItems,
		},
		{
			items: [keyboardShortcutsItem],
		},
		...(appBoxItems.isSuccess && appBoxItems.data?.length ? [{ title: t('Apps'), items: appBoxItems.data }] : []),
		{
			items: [logoutItem],
		},
	].filter((section) => section !== undefined);
};
