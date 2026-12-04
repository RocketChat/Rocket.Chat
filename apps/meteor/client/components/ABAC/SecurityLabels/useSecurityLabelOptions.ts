import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

import { ABACQueryKeys } from '../../../lib/queryKeys';

/**
 * What a label may be composed of in a room: as the room's default (`room`), or by the current user as sender.
 */
export const useSecurityLabelOptions = (rid: string, scope: 'room' | 'sender', enabled = true) => {
	const getOptions = useEndpoint('GET', '/v1/abac/rooms/:rid/security-labels/options', { rid });

	return useQuery({
		queryKey: ABACQueryKeys.securityLabelOptions(rid, scope),
		queryFn: async () => (await getOptions({ for: scope })).options,
		enabled,
	});
};
