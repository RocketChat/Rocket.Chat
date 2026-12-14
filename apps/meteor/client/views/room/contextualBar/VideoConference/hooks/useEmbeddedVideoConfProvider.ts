import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

import { videoConferenceQueryKeys } from '../../../../../lib/queryKeys';

/**
 * Whether the active video conference provider runs its calls inside the product, and whether that is still being
 * asked. `false` when no provider answers: that answer is a configuration error, so it is not retried, only asked
 * again the next time the question is mounted.
 */
export const useEmbeddedVideoConfProvider = (enabled: boolean): { embedded: boolean; isPending: boolean } => {
	const getCapabilities = useEndpoint('GET', '/v1/video-conference.capabilities');

	const { data, isLoading } = useQuery({
		queryKey: videoConferenceQueryKeys.capabilities(),
		queryFn: async () => (await getCapabilities()).capabilities,
		enabled,
		retry: false,
	});

	return { embedded: enabled && data?.embedded === true, isPending: enabled && isLoading };
};
