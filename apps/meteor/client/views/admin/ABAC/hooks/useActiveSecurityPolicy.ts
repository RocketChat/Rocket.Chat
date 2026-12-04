import { useEndpoint, usePermission, useSetting } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

import { ABACQueryKeys } from '../../../../lib/queryKeys';

/**
 * The security policy the local PDP labels messages with, or `null` when none is active. Only administrators who
 * manage the ABAC settings can read it; for everyone else, and while the PDP is not local, it is `undefined`.
 */
export const useActiveSecurityPolicy = () => {
	const canManageSettings = usePermission('manage-abac-admin-settings');
	const abacEnabled = useSetting('ABAC_Enabled', false);
	const pdpType = useSetting('ABAC_PDP_Type', 'local');
	const getSecurityPolicy = useEndpoint('GET', '/v1/abac/security-policy');

	return useQuery({
		queryKey: ABACQueryKeys.securityPolicy(),
		queryFn: async () => (await getSecurityPolicy()).policy,
		enabled: canManageSettings && abacEnabled && pdpType === 'local',
	});
};
