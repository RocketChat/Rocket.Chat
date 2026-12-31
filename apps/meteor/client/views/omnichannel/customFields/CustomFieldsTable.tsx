import { IconButton, Pagination, type TableColumnWidth } from '@rocket.chat/fuselage';
import { useDebouncedValue, useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { OperationResult } from '@rocket.chat/rest-typings';
import {
	GenericError,
	GenericTable,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableRow,
	GenericTableCell,
	GenericTableBody,
	GenericTableLoadingTable,
	usePaginatedQuery,
	usePagination,
	useSort,
	GenericNoResults,
	links,
} from '@rocket.chat/ui-client';
import { useEndpoint, useRouter } from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import FilterByText from '../../../components/FilterByText';
import { omnichannelQueryKeys } from '../../../lib/queryKeys';
import { useRemoveCustomField } from './useRemoveCustomField';

const CustomFieldsTable = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const [text, setText] = useState('');

	const { sortBy, sortDirection, setSort } = useSort<'_id' | 'label' | 'scope' | 'visibility'>('_id');

	const handleAddNew = useStableCallback(() => router.navigate('/omnichannel/customfields/new'));
	const onRowClick = useStableCallback((id: string) => () => router.navigate(`/omnichannel/customfields/edit/${id}`));

	const handleDelete = useRemoveCustomField();

	const debouncedText = useDebouncedValue(text, 500);
	const isSearching = Boolean(debouncedText);
	const query = useMemo(
		() => ({
			...(debouncedText && { text: debouncedText }),
			sort: JSON.stringify({ [sortBy]: sortDirection === 'asc' ? 1 : -1, ...(sortBy !== '_id' && { _id: 1 }) }),
		}),
		[debouncedText, sortBy, sortDirection],
	);

	const queryKey = omnichannelQueryKeys.livechat.customFields(query);
	const {
		current,
		itemsPerPage,
		setItemsPerPage: onSetItemsPerPage,
		setCurrent: onSetCurrent,
		...paginationProps
	} = usePagination({ resetKey: queryKey });

	const queryClient = useQueryClient();
	const getCustomFields = useEndpoint('GET', '/v1/livechat/custom-fields');
	const { data, isSuccess, isLoading, isFetching, isError, refetch } = usePaginatedQuery({
		query: {
			queryKey,
			queryFn: (page) => getCustomFields({ ...query, ...page }),
		},
		itemsKey: 'customFields',
		offset: current,
		count: itemsPerPage,
	});

	const isPastLastPage = isSuccess && current > 0 && current >= data.total;
	const lastPageOffset = Math.max(0, Math.ceil((data?.total ?? 0) / itemsPerPage) - 1) * itemsPerPage;
	const currentPageData = queryClient.getQueryData<OperationResult<'GET', '/v1/livechat/custom-fields'>>([
		...queryKey,
		{ offset: current, count: itemsPerPage },
	]);
	const isCurrentEmpty = isSuccess && !isPastLastPage && currentPageData?.total === 0;

	const [hadItems, setHadItems] = useState(false);
	if (isSuccess && !isPastLastPage) {
		if (data.customFields.length > 0 && !hadItems) {
			setHadItems(true);
		} else if (!isSearching && currentPageData?.total === 0 && hadItems) {
			setHadItems(false);
		}
	}

	useEffect(() => {
		if (isPastLastPage) {
			onSetCurrent(lastPageOffset);
		}
	}, [isPastLastPage, lastPageOffset, onSetCurrent]);

	const columns: TableColumnWidth[] = ['auto', 'auto', 'auto', 'auto', 'x60'];

	const headers = (
		<>
			<GenericTableHeaderCell key='field' direction={sortDirection} active={sortBy === '_id'} onClick={setSort} sort='_id'>
				{t('Field')}
			</GenericTableHeaderCell>
			<GenericTableHeaderCell key='label' direction={sortDirection} active={sortBy === 'label'} onClick={setSort} sort='label'>
				{t('Label')}
			</GenericTableHeaderCell>
			<GenericTableHeaderCell key='scope' direction={sortDirection} active={sortBy === 'scope'} onClick={setSort} sort='scope'>
				{t('Scope')}
			</GenericTableHeaderCell>
			<GenericTableHeaderCell
				key='visibility'
				direction={sortDirection}
				active={sortBy === 'visibility'}
				onClick={setSort}
				sort='visibility'
			>
				{t('Visibility')}
			</GenericTableHeaderCell>
			<GenericTableHeaderCell key='remove' />
		</>
	);

	return (
		<>
			{(hadItems || isSearching) && <FilterByText value={text} onChange={(event) => setText(event.target.value)} />}
			{!isError && (isLoading || isPastLastPage) && (
				<GenericTable columns={columns} aria-busy>
					<GenericTableHeader>{headers}</GenericTableHeader>
					<GenericTableBody>
						<GenericTableLoadingTable headerCells={5} />
					</GenericTableBody>
				</GenericTable>
			)}
			{isCurrentEmpty && isSearching && <GenericNoResults />}
			{isCurrentEmpty && !isSearching && (
				<GenericNoResults
					icon='file-sheets'
					title={t('No_custom_fields_yet')}
					description={t('No_custom_fields_yet_description')}
					buttonAction={handleAddNew}
					buttonTitle={t('Create_custom_field')}
					linkHref={links.go.omnichannelDocs}
					linkText={t('Learn_more_about_custom_fields')}
				/>
			)}

			{isSuccess && !isPastLastPage && data.customFields.length > 0 && (
				<>
					<GenericTable columns={columns} aria-label={t('Custom_Fields')} aria-busy={isFetching} aria-live='polite'>
						<GenericTableHeader>{headers}</GenericTableHeader>
						<GenericTableBody>
							{data.customFields.map(({ label, _id, scope, visibility }) => (
								<GenericTableRow key={_id} tabIndex={0} onClick={onRowClick(_id)} action>
									<GenericTableCell truncate>{_id}</GenericTableCell>
									<GenericTableCell truncate>{label}</GenericTableCell>
									<GenericTableCell truncate>{scope === 'visitor' ? t('Visitor') : t('Room')}</GenericTableCell>
									<GenericTableCell truncate>{visibility === 'visible' ? t('Visible') : t('Hidden')}</GenericTableCell>
									<GenericTableCell truncate>
										<IconButton
											icon='trash'
											size='small'
											title={t('Remove')}
											onClick={(e) => {
												e.stopPropagation();
												handleDelete(_id);
											}}
										/>
									</GenericTableCell>
								</GenericTableRow>
							))}
						</GenericTableBody>
					</GenericTable>
					<Pagination
						divider
						current={current}
						itemsPerPage={itemsPerPage}
						count={data.total || 0}
						onSetItemsPerPage={onSetItemsPerPage}
						onSetCurrent={onSetCurrent}
						{...paginationProps}
					/>
				</>
			)}
			{isError && <GenericError buttonAction={refetch} />}
		</>
	);
};

export default CustomFieldsTable;
