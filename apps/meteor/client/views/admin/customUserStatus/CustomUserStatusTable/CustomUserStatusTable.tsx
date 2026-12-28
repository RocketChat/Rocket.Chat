import { Pagination } from '@rocket.chat/fuselage';
import { useDebouncedValue } from '@rocket.chat/fuselage-hooks';
import {
	GenericTable,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableBody,
	GenericTableLoadingTable,
	usePaginatedQuery,
	usePagination,
	useSort,
	GenericNoResults as GenericNoResult,
} from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import type { MutableRefObject, ReactNode } from 'react';
import { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import FilterByText from '../../../../components/FilterByText';
import CustomUserStatusRow from './CustomUserStatusRow';

export type CustomUserStatusProps = {
	reload: MutableRefObject<() => void>;
	onClick: (id: string) => void;
	children?: ReactNode;
};

// TODO: Missing error state
const CustomUserStatus = ({ reload, onClick, children }: CustomUserStatusProps) => {
	const { t } = useTranslation();
	const [text, setText] = useState('');
	const debouncedText = useDebouncedValue(text, 500);
	const { sortBy, sortDirection, setSort } = useSort<'name' | 'statusType'>('name');

	const query = useMemo(
		() => ({
			name: debouncedText,
			sort: `{ "${sortBy}": ${sortDirection === 'asc' ? 1 : -1} }`,
		}),
		[debouncedText, sortBy, sortDirection],
	);

	const queryKey = useMemo(() => ['custom-user-statuses', query] as const, [query]);
	const {
		current,
		itemsPerPage,
		setItemsPerPage: onSetItemsPerPage,
		setCurrent: onSetCurrent,
		...paginationProps
	} = usePagination({ resetKey: queryKey });

	const getCustomUserStatus = useEndpoint('GET', '/v1/custom-user-status.list');

	const { data, isLoading, isFetching, isError, refetch } = usePaginatedQuery({
		query: {
			queryKey,
			queryFn: (page) => getCustomUserStatus({ ...query, ...page }),
			meta: {
				apiErrorToastMessage: true,
			},
		},
		itemsKey: 'statuses',
		offset: current,
		count: itemsPerPage,
	});

	const isPastLastPage = !isFetching && !isError && !!data && current > 0 && current >= data.total;
	const lastPageOffset = Math.max(0, Math.ceil((data?.total ?? 0) / itemsPerPage) - 1) * itemsPerPage;

	useEffect(() => {
		if (isPastLastPage) {
			onSetCurrent((offset) => Math.min(offset, lastPageOffset));
		}
	}, [isPastLastPage, lastPageOffset, onSetCurrent]);

	useEffect(() => {
		reload.current = () => {
			void refetch();
		};
	}, [reload, refetch]);

	return (
		<>
			<FilterByText value={text} onChange={(event) => setText(event.target.value)}>
				{children}
			</FilterByText>
			{data?.statuses.length === 0 && <GenericNoResult />}
			{(isLoading || (data && data.statuses.length > 0)) && (
				<>
					<GenericTable>
						<GenericTableHeader>
							<GenericTableHeaderCell key='name' direction={sortDirection} active={sortBy === 'name'} onClick={setSort} sort='name'>
								{t('Status_name')}
							</GenericTableHeaderCell>
							<GenericTableHeaderCell
								key='presence'
								direction={sortDirection}
								active={sortBy === 'statusType'}
								onClick={setSort}
								sort='statusType'
							>
								{t('Presence')}
							</GenericTableHeaderCell>
						</GenericTableHeader>
						<GenericTableBody>
							{isLoading && <GenericTableLoadingTable headerCells={2} />}
							{data?.statuses.map((status) => (
								<CustomUserStatusRow key={status._id} status={status} onClick={onClick} />
							))}
						</GenericTableBody>
					</GenericTable>
					{data && (
						<Pagination
							current={current}
							itemsPerPage={itemsPerPage}
							count={data.total}
							onSetItemsPerPage={onSetItemsPerPage}
							onSetCurrent={onSetCurrent}
							{...paginationProps}
						/>
					)}
				</>
			)}
		</>
	);
};

export default CustomUserStatus;
