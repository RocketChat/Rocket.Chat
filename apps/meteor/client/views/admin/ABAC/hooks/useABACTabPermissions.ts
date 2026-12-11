import { usePermission, useSetting } from '@rocket.chat/ui-contexts';

export type ABACTab = 'settings' | 'room-attributes' | 'rooms' | 'security-labels' | 'peer-clearances' | 'fmn-profile' | 'logs';

export const ABAC_TAB_ORDER: ABACTab[] = [
	'settings',
	'room-attributes',
	'rooms',
	'security-labels',
	'peer-clearances',
	'fmn-profile',
	'logs',
];

/**
 * Which tabs of the ABAC page the user may open; a tab about a feature that is off is not offered.
 */
export const useABACTabPermissions = (): Record<ABACTab, boolean> => {
	const canManageSettings = usePermission('manage-abac-admin-settings');
	const abacEnabled = useSetting('ABAC_Enabled', false);
	const pdpType = useSetting('ABAC_PDP_Type', 'local');
	const securityLabelsEnabled = useSetting('ABAC_Security_Labels_Enabled', false);
	const canViewPrivilegedSettings = usePermission('view-privileged-setting');
	const xmppServerEnabled = useSetting('XMPP_Server_Enabled', false);

	return {
		'settings': canManageSettings,
		'room-attributes': usePermission('manage-abac-admin-room-attributes'),
		'rooms': usePermission('manage-abac-admin-rooms'),
		'security-labels': canManageSettings,
		'peer-clearances': canManageSettings && abacEnabled && pdpType === 'local' && securityLabelsEnabled,
		'fmn-profile': canViewPrivilegedSettings && xmppServerEnabled,
		'logs': usePermission('view-abac-admin-audit'),
	};
};
