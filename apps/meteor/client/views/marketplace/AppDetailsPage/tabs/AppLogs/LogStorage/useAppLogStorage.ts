import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';
import { useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { marketplaceQueryKeys } from '../../../../../../lib/queryKeys';

/**
 * Which of an app's logs the server stores, and how an admin changes it.
 */
export const useAppLogStorage = (appId: string) => {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();
	const getLogStorage = useEndpoint('GET', '/apps/:id/log-storage', { id: appId });
	const setLogStorage = useEndpoint('POST', '/apps/:id/log-storage', { id: appId });

	const query = useQuery({ queryKey: marketplaceQueryKeys.appLogStorage(appId), queryFn: () => getLogStorage() });

	const { mutate, isPending: isUpdating } = useMutation({
		mutationFn: ({ policy }: { appId: string; policy: AppLogStoragePolicy }) => setLogStorage({ policy }),
		// The app comes from the save, not from the current render: the admin may have opened another app since
		onSuccess: async (logStorage, saved) => {
			const queryKey = marketplaceQueryKeys.appLogStorage(saved.appId);

			// A read that started before the save would put the old policy back
			await queryClient.cancelQueries({ queryKey });
			queryClient.setQueryData(queryKey, logStorage);
			dispatchToastMessage({ type: 'success', message: t('App_log_storage_updated') });
		},
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	const setPolicy = (policy: AppLogStoragePolicy) => mutate({ appId, policy });

	return { ...query, setPolicy, isUpdating };
};
