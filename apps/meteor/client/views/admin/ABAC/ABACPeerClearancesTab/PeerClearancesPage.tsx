import { Button, Pagination, type TableColumnWidth } from '@rocket.chat/fuselage';
import { useDebouncedValue } from '@rocket.chat/fuselage-hooks';
import {
	GenericError,
	GenericNoResults,
	GenericTable,
	GenericTableBody,
	GenericTableCell,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableLoadingTable,
	GenericTableRow,
	useFormatDateAndTime,
	usePaginatedQuery,
	usePagination,
} from '@rocket.chat/ui-client';
import { useEndpoint, useRouter } from '@rocket.chat/ui-contexts';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import PeerClearanceMenu from './PeerClearanceMenu';
import { FilterBar, FilterBarSearch } from '../../../../components/FilterBar';
import TableIdentityCell from '../../../../components/TableCells/TableIdentityCell';
import TagList from '../../../../components/TagList';
import { ABACQueryKeys } from '../../../../lib/queryKeys';

const columns: TableColumnWidth[] = ['auto', 'auto', 'auto', 40];

/**
 * The remote XMPP servers that hold a clearance, with what each is cleared for and when it last changed.
 */
const PeerClearancesPage = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const formatDate = useFormatDateAndTime();
	const clearanceHeaderId = useId();

	const [text, setText] = useState('');
	const debouncedText = useDebouncedValue(text, 200);
	const getPeers = useEndpoint('GET', '/v1/abac/xmpp/peers');

	const query = useMemo((): Record<string, string> => (debouncedText ? { filter: debouncedText } : {}), [debouncedText]);
	const queryKey = ABACQueryKeys.xmppPeers.list(query);
	const { current, itemsPerPage, setItemsPerPage, setCurrent, ...paginationProps } = usePagination({ resetKey: queryKey });

	const { data, isLoading, isError, refetch } = usePaginatedQuery({
		query: {
			queryKey,
			queryFn: (page) => getPeers({ ...query, ...page }),
		},
		itemsKey: 'peers',
		offset: current,
		count: itemsPerPage,
	});

	const handleAdd = () => router.navigate({ name: 'admin-ABAC', params: { tab: 'peer-clearances', context: 'new' } });

	const renderContent = () => {
		if (isError) {
			return <GenericError buttonAction={() => void refetch()} buttonTitle={t('Retry')} />;
		}

		if (!isLoading && !data?.peers.length) {
			return debouncedText ? (
				<GenericNoResults />
			) : (
				<GenericNoResults
					icon='globe'
					title={t('ABAC_Xmpp_Peer_Clearances_Empty')}
					description={t('ABAC_Xmpp_Peer_Clearances_Empty_Description')}
					buttonTitle={t('ABAC_Xmpp_Peer_Clearance_Add')}
					buttonAction={handleAdd}
				/>
			);
		}

		return (
			<>
				<GenericTable columns={columns} aria-label={t('ABAC_Xmpp_Peer_Clearances')}>
					<GenericTableHeader>
						<GenericTableHeaderCell>{t('ABAC_Xmpp_Peer_Domain')}</GenericTableHeaderCell>
						<GenericTableHeaderCell id={clearanceHeaderId}>{t('ABAC_Xmpp_Peer_Cleared_For')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('ABAC_Xmpp_Peer_Clearance_Last_Change')}</GenericTableHeaderCell>
						<GenericTableHeaderCell key='spacer' />
					</GenericTableHeader>
					<GenericTableBody>
						{isLoading && <GenericTableLoadingTable headerCells={columns.length} />}
						{data?.peers.map((peer) => (
							<GenericTableRow key={peer._id}>
								<GenericTableCell truncate>{peer._id}</GenericTableCell>
								<GenericTableCell>
									<TagList
										disabled
										aria-labelledby={clearanceHeaderId}
										tags={peer.abacAttributes.map(({ key, values }) => t('ABAC_Xmpp_Peer_Clearance_Attribute', { key, values }))}
									/>
								</GenericTableCell>
								<GenericTableCell>
									<TableIdentityCell
										title={peer._updatedAt ? formatDate(peer._updatedAt) : ''}
										subtitle={peer.updatedBy.username && t('ABAC_Xmpp_Peer_Clearance_Changed_By', { username: peer.updatedBy.username })}
									/>
								</GenericTableCell>
								<GenericTableCell>
									<PeerClearanceMenu domain={peer._id} />
								</GenericTableCell>
							</GenericTableRow>
						))}
					</GenericTableBody>
				</GenericTable>
				<Pagination
					divider
					current={current}
					itemsPerPage={itemsPerPage}
					count={data?.total || 0}
					onSetItemsPerPage={setItemsPerPage}
					onSetCurrent={setCurrent}
					{...paginationProps}
				/>
			</>
		);
	};

	return (
		<>
			<FilterBar>
				<FilterBarSearch placeholder={t('ABAC_Xmpp_Peer_Search')} value={text} onChange={(event) => setText(event.target.value)} />
				<Button variant='primary' onClick={handleAdd}>
					{t('ABAC_Xmpp_Peer_Clearance_Add')}
				</Button>
			</FilterBar>
			{renderContent()}
		</>
	);
};

export default PeerClearancesPage;
