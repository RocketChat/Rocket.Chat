import { defaultFeaturesPreview } from '@rocket.chat/ui-client';

import { hasPermission, hasAtLeastOnePermission, hasAllPermission } from '../../lib/authorization';
import { createSidebarItems } from '../../lib/createSidebarItems';

export const {
	registerSidebarItem: registerAdminSidebarItem,
	unregisterSidebarItem,
	getSidebarItems: getAdminSidebarItems,
	subscribeToSidebarItems: subscribeToAdminSidebarItems,
} = createSidebarItems([
	{
		href: '/admin/info',
		i18nLabel: 'Workspace',
		icon: 'info-circled',
		permissionGranted: (): boolean => hasPermission('view-statistics'),
	},
	{
		href: '/admin/subscription',
		i18nLabel: 'Subscription',
		icon: 'card',
		permissionGranted: (): boolean => hasPermission('manage-cloud'),
	},
	{
		href: '/admin/engagement/users',
		i18nLabel: 'Engagement',
		icon: 'dashboard',
		permissionGranted: (): boolean => hasPermission('view-engagement-dashboard'),
	},
	{
		href: '/admin/moderation',
		i18nLabel: 'Moderation',
		icon: 'shield-alt',
		tag: 'Beta',
		permissionGranted: (): boolean => hasPermission('view-moderation-console'),
	},
	{
		href: '/admin/rooms',
		i18nLabel: 'Rooms',
		icon: 'hashtag',
		permissionGranted: (): boolean => hasPermission('view-room-administration'),
	},
	{
		href: '/admin/users',
		i18nLabel: 'Users',
		icon: 'team',
		permissionGranted: (): boolean => hasPermission('view-user-administration'),
	},
	{
		href: '/admin/ai-center',
		i18nLabel: 'AI_Center',
		icon: 'stars',
		tag: 'Beta',
		permissionGranted: (): boolean =>
			hasAtLeastOnePermission(['view-privileged-setting', 'edit-privileged-setting', 'manage-selected-settings']),
	},
	{
		href: '/admin/invites',
		i18nLabel: 'Invites',
		icon: 'user-plus',
		permissionGranted: (): boolean => hasPermission('create-invite-links'),
	},
	{
		href: '/admin/user-status',
		i18nLabel: 'Status_and_presence',
		icon: 'user',
		permissionGranted: (): boolean => hasAtLeastOnePermission(['manage-user-status']),
	},
	{
		href: '/admin/permissions',
		i18nLabel: 'Permissions',
		icon: 'user-lock',
		permissionGranted: (): boolean => hasAtLeastOnePermission(['access-permissions', 'access-setting-permissions']),
	},
	{
		href: '/admin/ABAC',
		i18nLabel: 'ABAC',
		icon: 'team-lock',
		permissionGranted: (): boolean =>
			hasPermission('abac-management') &&
			hasAtLeastOnePermission([
				'manage-abac-admin-settings',
				'manage-abac-admin-room-attributes',
				'manage-abac-admin-rooms',
				'view-abac-admin-audit',
			]),
	},
	{
		href: '/admin/xmpp-forms',
		i18nLabel: 'XMPP_Forms',
		icon: 'clipboard',
		permissionGranted: (): boolean => hasPermission('manage-xmpp-forms'),
	},
	{
		href: '/admin/device-management',
		i18nLabel: 'Device_Management',
		icon: 'mobile',
		permissionGranted: (): boolean => hasPermission('view-device-management'),
	},
	{
		href: '/admin/email-inboxes',
		i18nLabel: 'Email_Inboxes',
		icon: 'mail',
		tag: 'Alpha',
		permissionGranted: (): boolean => hasPermission('manage-email-inbox'),
	},
	{
		href: '/admin/mailer',
		icon: 'mail',
		i18nLabel: 'Mailer',
		permissionGranted: (): boolean => hasAllPermission('access-mailer'),
	},
	{
		href: '/admin/third-party-login',
		i18nLabel: 'Third_party_login',
		icon: 'login',
		permissionGranted: (): boolean => hasAllPermission('manage-oauth-apps'),
	},
	{
		href: '/admin/integrations',
		i18nLabel: 'Integrations',
		icon: 'code',
		permissionGranted: (): boolean =>
			hasAtLeastOnePermission([
				'manage-outgoing-integrations',
				'manage-own-outgoing-integrations',
				'manage-incoming-integrations',
				'manage-own-incoming-integrations',
			]),
	},
	{
		href: '/admin/import',
		i18nLabel: 'Import',
		icon: 'import',
		permissionGranted: (): boolean => hasPermission('run-import'),
	},
	{
		href: '/admin/analytic-reports',
		i18nLabel: 'Reports',
		icon: 'post',
		permissionGranted: (): boolean => hasPermission('view-logs'),
	},
	{
		href: '/admin/sounds',
		i18nLabel: 'Sounds',
		icon: 'volume',
		permissionGranted: (): boolean => hasPermission('manage-sounds'),
	},
	{
		href: '/admin/emoji',
		i18nLabel: 'Emoji',
		icon: 'emoji',
		permissionGranted: (): boolean => hasPermission('manage-emoji'),
	},
	{
		href: '/admin/feature-preview',
		i18nLabel: 'Feature_preview',
		icon: 'flask',
		permissionGranted: (): boolean =>
			hasAllPermission(['manage-feature-preview', 'edit-privileged-setting']) && defaultFeaturesPreview?.length > 0,
	},
	{
		href: '/admin/settings',
		i18nLabel: 'Settings',
		icon: 'customize',
		permissionGranted: (): boolean =>
			hasAtLeastOnePermission(['view-privileged-setting', 'edit-privileged-setting', 'manage-selected-settings']),
	},
]);
