import { defaultFeaturesPreview, FeaturePreviewBadge } from '@rocket.chat/ui-client';

import { hasPermission, hasAtLeastOnePermission } from '../../lib/authorization';
import { createSidebarItems } from '../../lib/createSidebarItems';
import { settings } from '../../lib/settings';

export const {
	registerSidebarItem: registerAccountSidebarItem,
	unregisterSidebarItem,
	getSidebarItems: getAccountSidebarItems,
	subscribeToSidebarItems: subscribeToAccountSidebarItems,
} = createSidebarItems([
	{
		href: '/account/profile',
		i18nLabel: 'Profile',
		icon: 'user',
		permissionGranted: (): boolean => settings.peek('Accounts_AllowUserProfileChange') ?? true,
	},
	{
		href: '/account/preferences',
		i18nLabel: 'Preferences',
		icon: 'customize',
	},
	{
		href: '/account/security',
		i18nLabel: 'Security',
		icon: 'lock',
		permissionGranted: (): boolean =>
			(settings.peek('Accounts_TwoFactorAuthentication_Enabled') ?? true) ||
			(settings.peek('E2E_Enable') ?? false) ||
			(settings.peek('Accounts_AllowPasswordChange') ?? true) ||
			(Boolean(settings.peek('Federation_Service_Enabled')) &&
				Boolean(settings.peek('Federation_Service_Join_Encrypted_Rooms')) &&
				hasPermission('access-federation')),
	},
	{
		href: '/account/tokens',
		i18nLabel: 'Personal_Access_Tokens',
		icon: 'key',
		permissionGranted: (): boolean => hasPermission('create-personal-access-tokens'),
	},
	{
		href: '/account/omnichannel',
		i18nLabel: 'Omnichannel',
		icon: 'headset',
		permissionGranted: (): boolean => hasAtLeastOnePermission(['send-omnichannel-chat-transcript', 'request-pdf-transcript']),
	},
	{
		href: '/account/feature-preview',
		i18nLabel: 'Feature_preview',
		icon: 'flask',
		badge: () => <FeaturePreviewBadge />,
		permissionGranted: () => Boolean(settings.peek<boolean>('Accounts_AllowFeaturePreview')) && defaultFeaturesPreview?.length > 0,
	},
	{
		href: '/account/accessibility-and-appearance',
		i18nLabel: 'Accessibility_and_Appearance',
		icon: 'person-arms-spread',
	},
]);
