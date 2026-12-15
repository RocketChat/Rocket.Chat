import { useRouter } from '@rocket.chat/ui-contexts';
import { useCallback } from 'react';

import type { FmnProfileTarget } from '../ABACFmnProfileTab/fmnProfileDeviations';

/**
 * Takes the administrator to where a deviation of the FMN profile is corrected.
 */
export const useOpenFmnProfileTarget = () => {
	const router = useRouter();

	return useCallback(
		(target: FmnProfileTarget) => {
			if (target === 'xmpp-settings') {
				router.navigate({ name: 'admin-settings', params: { group: 'Federation' } });
				return;
			}
			router.navigate({ name: 'admin-ABAC', params: { tab: target } });
		},
		[router],
	);
};
