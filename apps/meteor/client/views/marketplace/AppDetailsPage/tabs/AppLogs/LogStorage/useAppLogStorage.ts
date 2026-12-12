import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';
import { useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { marketplaceQueryKeys } from '../../../../../../lib/queryKeys';

/**
 * Which of an app's logs the server stores, and how an admin changes it.
 *
 * The calling component must serve one app for its whole life.
 */
export const useAppLogStorage = (appId: string) => {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();
	const getLogStorage = useEndpoint('GET', '/apps/:id/log-storage', { id: appId });
	const setLogStorage = useEndpoint('POST', '/apps/:id/log-storage', { id: appId });

	const queryKey = marketplaceQueryKeys.appLogStorage(appId);

	const query = useQuery({ queryKey, queryFn: () => getLogStorage() });

	const { mutate: setPolicy } = useMutation({
		mutationKey: queryKey,
		mutationFn: (policy: AppLogStoragePolicy) => setLogStorage({ policy }),
		onSuccess: async (logStorage) => {
			// A read that started before the save would put the old policy back
			await queryClient.cancelQueries({ queryKey });
			queryClient.setQueryData(queryKey, logStorage);
			dispatchToastMessage({ type: 'success', message: t('App_log_storage_updated') });
		},
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	// Counts a save started before the admin left this app and came back, so a second save can't overtake it
	const isUpdating = useIsMutating({ mutationKey: queryKey }) > 0;

	return { ...query, setPolicy, isUpdating };
};
