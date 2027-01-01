import { Button, ButtonGroup, Pagination } from '@rocket.chat/fuselage';
import { CustomScrollbars, GenericNoResults, usePagination, Page, PageHeader, PageContent } from '@rocket.chat/ui-client';
import { useToastMessageDispatch, useRouteParameter, useEndpoint, useRouter } from '@rocket.chat/ui-contexts';
import { hashKey, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { useMemo, useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { sdk } from '../../../../../lib/SDKClient';
import HistoryContent from './HistoryContent';

const OutgoingWebhookHistoryPage = (props: ComponentProps<typeof Page>) => {
	const dispatchToastMessage = useToastMessageDispatch();
	const { t } = useTranslation();
	const router = useRouter();

	const { itemsPerPage, setItemsPerPage, current, setCurrent, itemsPerPageLabel, showingResultsLabel } = usePagination();

	const [mounted, setMounted] = useState(false);
	const [isClearing, setIsClearing] = useState(false);
	const activeFetchRef = useRef<{ id: number; key: string } | null>(null);
	const nextFetchIdRef = useRef(0);
	const pendingInsertKeyRef = useRef<string | null>(null);

	const clearIntegrationHistory = useEndpoint('POST', '/v1/integrations.clearHistory');

	const id = useRouteParameter('id') as string;

	const query = useMemo(
		() => ({
			id,
			count: itemsPerPage,
			offset: current,
		}),
		[id, itemsPerPage, current],
	);

	const fetchHistory = useEndpoint('GET', '/v1/integrations.history');

	const queryKey = useMemo(() => ['integrations/history', id, itemsPerPage, current], [id, itemsPerPage, current]);
	const queryKeyHash = useMemo(() => hashKey(queryKey), [queryKey]);

	const queryClient = useQueryClient();

	type HistoryData = Awaited<ReturnType<typeof fetchHistory>>;

	const { data, isPending, isFetching, refetch } = useQuery({
		queryKey,
		queryFn: async ({ queryKey: currentQueryKey }) => {
			const fetchId = ++nextFetchIdRef.current;
			const requestKey = hashKey(currentQueryKey);
			activeFetchRef.current = { id: fetchId, key: requestKey };
			if (pendingInsertKeyRef.current === requestKey) {
				pendingInsertKeyRef.current = null;
			}
			try {
				const result = await fetchHistory(query);
				setMounted(true);
				return result;
			} finally {
				if (activeFetchRef.current?.id === fetchId) {
					activeFetchRef.current = null;
				}
			}
		},
		gcTime: 99999,
		staleTime: 99999,
	});

	const handleClearHistory = async (): Promise<void> => {
		setIsClearing(true);
		try {
			await clearIntegrationHistory({ integrationId: id });
			dispatchToastMessage({ type: 'success', message: t('Integration_History_Cleared') });
			await refetch();
		} catch (e) {
			dispatchToastMessage({ type: 'error', message: e });
		} finally {
			setIsClearing(false);
		}
	};

	useEffect(() => {
		if (!isFetching && pendingInsertKeyRef.current === queryKeyHash) {
			pendingInsertKeyRef.current = null;
			void refetch();
		}
	}, [isFetching, queryKeyHash, refetch]);

	useEffect(() => {
		if (mounted) {
			return sdk.stream('integrationHistory', [id], (integration) => {
				if (integration.type === 'inserted') {
					if (activeFetchRef.current?.key === queryKeyHash) {
						pendingInsertKeyRef.current = queryKeyHash;
						return;
					}
					if (!queryClient.getQueryData<HistoryData>(queryKey)) {
						void refetch();
						return;
					}
					queryClient.setQueryData<HistoryData>(queryKey, (oldData): HistoryData | undefined => {
						if (!oldData || !integration.data) {
							return oldData;
						}
						return {
							...oldData,
							history: [integration.data as unknown as HistoryData['history'][number]].concat(oldData.history),
							total: oldData.total + 1,
						};
					});
				}

				if (integration.type === 'updated') {
					queryClient.setQueryData<HistoryData>(queryKey, (oldData): HistoryData | undefined => {
						if (!oldData) {
							return;
						}
						const index = oldData.history.findIndex(({ _id }) => _id === id);
						if (index === -1) {
							return;
						}
						Object.assign(oldData.history[index], integration.diff);
						return { ...oldData };
					});
					return;
				}

				if (integration.type === 'removed') {
					refetch();
				}
			}).stop;
		}
	}, [id, mounted, queryClient, queryKey, queryKeyHash, refetch]);

	return (
		<Page flexDirection='column' {...props}>
			<PageHeader
				title={t('Integration_Outgoing_WebHook_History')}
				onClickBack={() => router.navigate(`/admin/integrations/edit/outgoing/${id}`)}
			>
				<ButtonGroup>
					<Button icon='trash' variant='danger' onClick={handleClearHistory} disabled={!data?.total || isClearing || isFetching}>
						{t('clear_history')}
					</Button>
				</ButtonGroup>
			</PageHeader>
			<PageContent>
				{!isPending && !data?.total ? (
					<GenericNoResults icon='history' title={t('Integration_Outgoing_WebHook_No_History')} />
				) : (
					<>
						<CustomScrollbars>
							<HistoryContent data={data?.history ?? []} isLoading={isPending} />
						</CustomScrollbars>
						<Pagination
							current={current}
							itemsPerPage={itemsPerPage}
							itemsPerPageLabel={itemsPerPageLabel}
							showingResultsLabel={showingResultsLabel}
							count={data?.total || 0}
							onSetItemsPerPage={setItemsPerPage}
							onSetCurrent={setCurrent}
						/>
					</>
				)}
			</PageContent>
		</Page>
	);
};

export default OutgoingWebhookHistoryPage;
