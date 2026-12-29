import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

export const useMessageSearchProviderQuery = () => {
	const getSearchProvider = useEndpoint('GET', '/v1/chat.getSearchProvider');
	return useQuery({
		queryKey: ['search', 'provider'] as const,
		queryFn: async () => (await getSearchProvider()).provider,
	});
};
