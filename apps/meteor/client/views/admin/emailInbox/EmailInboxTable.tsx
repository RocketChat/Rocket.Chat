import { Pagination, States, StatesAction, StatesActions, StatesIcon, StatesTitle } from '@rocket.chat/fuselage';
import {
	GenericTable,
	GenericTableBody,
	GenericTableCell,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableLoadingTable,
	GenericTableRow,
	usePaginatedQuery,
	usePagination,
	useSort,
	GenericNoResults,
} from '@rocket.chat/ui-client';
import { useRoute, useEndpoint } from '@rocket.chat/ui-contexts';
import { useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { onActivationKey } from '../../../lib/utils/onActivationKey';
import SendTestButton from './SendTestButton';

const EmailInboxTable = () => {
	const { t } = useTranslation();
	const router = useRoute('admin-email-inboxes');
	const { sortBy, sortDirection, setSort } = useSort<'name' | 'email' | 'active'>('name');

	const onClick = useCallback(
		(_id: string) => (): void => {
			router.push({
				context: 'edit',
				_id,
			});
		},
		[router],
	);

	const endpoint = useEndpoint('GET', '/v1/email-inbox.list');

	const query = {
		sort: JSON.stringify({ [sortBy]: sortDirection === 'asc' ? 1 : -1 }),
	};

	const queryKey = ['email-list', query];
	const {
		current,
		itemsPerPage,
		setItemsPerPage: onSetItemsPerPage,
		setCurrent: onSetCurrent,
		...paginationProps
	} = usePagination({ resetKey: queryKey });

	const result = usePaginatedQuery({
		query: {
			queryKey,
			queryFn: (page) => endpoint({ ...query, ...page }),
		},
		itemsKey: 'emailInboxes',
		offset: current,
		count: itemsPerPage,
	});

	const headers = useMemo(
		() => [
			<GenericTableHeaderCell key='name' direction={sortDirection} active={sortBy === 'name'} onClick={setSort}>
				{t('Name')}
			</GenericTableHeaderCell>,
			<GenericTableHeaderCell key='email' direction={sortDirection} active={sortBy === 'email'} onClick={setSort}>
				{t('Email')}
			</GenericTableHeaderCell>,
			<GenericTableHeaderCell key='active' direction={sortDirection} active={sortBy === 'active'} onClick={setSort}>
				{t('Active')}
			</GenericTableHeaderCell>,
			<GenericTableHeaderCell key='action'>{t('Action')}</GenericTableHeaderCell>,
		],
		[setSort, sortBy, sortDirection, t],
	);

	return (
		<>
			{result.isPending && (
				<GenericTable>
					<GenericTableHeader>{headers}</GenericTableHeader>
					<GenericTableBody>
						<GenericTableLoadingTable headerCells={4} />
					</GenericTableBody>
				</GenericTable>
			)}
			{result.isSuccess && result.data.emailInboxes.length > 0 && (
				<>
					<GenericTable>
						<GenericTableHeader>{headers}</GenericTableHeader>
						<GenericTableBody>
							{result.data.emailInboxes.map((emailInbox) => (
								<GenericTableRow
									key={emailInbox._id}
									onKeyDown={onActivationKey(onClick(emailInbox._id))}
									onClick={onClick(emailInbox._id)}
									tabIndex={0}
									role='link'
									action
								>
									<GenericTableCell truncate>{emailInbox.name}</GenericTableCell>
									<GenericTableCell truncate>{emailInbox.email}</GenericTableCell>
									<GenericTableCell truncate>{emailInbox.active ? t('Yes') : t('No')}</GenericTableCell>
									<SendTestButton id={emailInbox._id} />
								</GenericTableRow>
							))}
						</GenericTableBody>
					</GenericTable>
					<Pagination
						divider
						current={current}
						itemsPerPage={itemsPerPage}
						count={result.data.total}
						onSetItemsPerPage={onSetItemsPerPage}
						onSetCurrent={onSetCurrent}
						{...paginationProps}
					/>
				</>
			)}
			{result.isSuccess && result.data.emailInboxes.length === 0 && <GenericNoResults />}
			{result.isError && (
				<States>
					<StatesIcon name='warning' variation='danger' />
					<StatesTitle>{t('Something_went_wrong')}</StatesTitle>
					<StatesActions>
						<StatesAction onClick={() => result.refetch()}>{t('Reload_page')}</StatesAction>
					</StatesActions>
				</States>
			)}
		</>
	);
};

export default EmailInboxTable;
