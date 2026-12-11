import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';
import { useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { marketplaceQueryKeys } from '../../../../../../lib/queryKeys';

/**
 * Which of an app's logs the server stores, and how an admin changes it.
 *
 * The endpoints, the cache key and the pending state all follow `appId`, so the component that
 * calls this must not outlive its app: a save still in flight would move to the next app.
 */
export const useAppLogStorage = (appId: string) => {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();
	const getLogStorage = useEndpoint('GET', '/apps/:id/log-storage', { id: appId });
	const setLogStorage = useEndpoint('POST', '/apps/:id/log-storage', { id: appId });

	const queryKey = marketplaceQueryKeys.appLogStorage(appId);

	const query = useQuery({ queryKey, queryFn: () => getLogStorage() });

	const { mutate: setPolicy, isPending: isUpdating } = useMutation({
		mutationFn: (policy: AppLogStoragePolicy) => setLogStorage({ policy }),
		onSuccess: async (logStorage) => {
			// A read that started before the save would put the old policy back
			await queryClient.cancelQueries({ queryKey });
			queryClient.setQueryData(queryKey, logStorage);
			dispatchToastMessage({ type: 'success', message: t('App_log_storage_updated') });
		},
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	return { ...query, setPolicy, isUpdating };
};
