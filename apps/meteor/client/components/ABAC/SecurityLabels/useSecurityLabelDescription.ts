import type { ISecurityLabel } from '@rocket.chat/core-typings';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { ABACQueryKeys } from '../../../lib/queryKeys';

/**
 * How a label reads under the workspace policy, in the user's language; idle without a label.
 */
export const useSecurityLabelDescription = (label: ISecurityLabel | undefined) => {
	const describe = useEndpoint('POST', '/v1/abac/security-labels/describe');

	return useQuery({
		queryKey: ABACQueryKeys.securityLabelDescription(label as ISecurityLabel),
		queryFn: () => describe({ label: label as ISecurityLabel }),
		enabled: Boolean(label),
		placeholderData: keepPreviousData,
	});
};
