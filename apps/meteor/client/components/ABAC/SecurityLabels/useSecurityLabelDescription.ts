import type { ISecurityLabel } from '@rocket.chat/core-typings';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { ABACQueryKeys } from '../../../lib/queryKeys';

/**
 * How a label reads under the workspace policy, in the user's language; idle without a label.
 */
export const useSecurityLabelDescription = (label: ISecurityLabel | undefined) => {
	const describe = useEndpoint('POST', '/v1/abac/security-labels/describe');
	// The description depends on what the label marks, not on when it was applied, so a stored label's dates stay out
	const marked: ISecurityLabel | undefined = label && {
		policyId: label.policyId,
		classification: label.classification,
		categories: label.categories,
	};

	return useQuery({
		queryKey: ABACQueryKeys.securityLabelDescription(marked as ISecurityLabel),
		queryFn: () => describe({ label: marked as ISecurityLabel }),
		enabled: Boolean(marked),
		placeholderData: keepPreviousData,
	});
};
