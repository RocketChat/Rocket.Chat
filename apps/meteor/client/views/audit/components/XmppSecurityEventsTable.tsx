import type { XmppAuditServerEventKey } from '@rocket.chat/core-typings';
import { InputBox, Pagination, Select, type SelectOption } from '@rocket.chat/fuselage';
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
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar, FilterBarFilters, FilterBarSearch } from '../../../components/FilterBar';
import DateRangePicker, { type DateRangePreset } from '../../admin/moderation/helpers/DateRangePicker';
import { XMPP_SECURITY_EVENT_LABELS, toXmppSecurityEventRow } from '../utils/xmppSecurityEventRow';

const COLUMNS = 6;

const today = () => new Date().toISOString().split('T')[0];

/**
 * The XMPP security events, filtered by event type, peer domain and date range, one page at a time.
 */
const XmppSecurityEventsTable = () => {
	const { t } = useTranslation();
	const formatDate = useFormatDateAndTime();

	const [type, setType] = useState<XmppAuditServerEventKey | 'all'>('all');
	const [domain, setDomain] = useState('');
	const [startDate, setStartDate] = useState(today);
	const [endDate, setEndDate] = useState(today);
	const [preset, setPreset] = useState<DateRangePreset | null>('today');
	const debouncedDomain = useDebouncedValue(domain.trim(), 300);

	const typeOptions = useMemo<SelectOption[]>(
		() => [
			['all', t('All')],
			...Object.entries(XMPP_SECURITY_EVENT_LABELS).map(([value, label]): SelectOption => [value, t(label)]),
		],
		[t],
	);

	const query = useMemo(
		() => ({
			...(type !== 'all' && { type }),
			...(debouncedDomain && { domain: debouncedDomain }),
			...(startDate && { start: new Date(`${startDate}T00:00:00.000`).toISOString() }),
			...(endDate && { end: new Date(`${endDate}T23:59:59.999`).toISOString() }),
		}),
		[type, debouncedDomain, startDate, endDate],
	);

	const getEvents = useEndpoint('GET', '/v1/audit.xmpp');
	const queryKey = ['audit.xmpp', query] as const;
	const { current, itemsPerPage, setItemsPerPage, setCurrent, ...paginationProps } = usePagination({ resetKey: queryKey });

	const { data, isLoading, isError, refetch } = usePaginatedQuery({
		query: {
			queryKey,
			queryFn: (page) => getEvents({ ...query, ...page }),
		},
		itemsKey: 'events',
		offset: current,
		count: itemsPerPage,
	});

	const rows = useMemo(() => data?.events.map((event) => toXmppSecurityEventRow(event, t)), [data, t]);

	const renderContent = () => {
		if (isError) {
			return <GenericError buttonAction={() => void refetch()} buttonTitle={t('Retry')} />;
		}

		if (!isLoading && !rows?.length) {
			return (
				<GenericNoResults icon='shield-check' title={t('XMPP_Security_Events_Empty')} description={t('XMPP_Security_Events_Empty_Description')} />
			);
		}

		return (
			<>
				<GenericTable aria-label={t('XMPP_Security_Events')}>
					<GenericTableHeader>
						<GenericTableHeaderCell>{t('Time')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('XMPP_Security_Event')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('XMPP_Security_Event_Peer_Domain')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Room')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('XMPP_Security_Event_Outcome')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Details')}</GenericTableHeaderCell>
					</GenericTableHeader>
					<GenericTableBody>
						{isLoading && <GenericTableLoadingTable headerCells={COLUMNS} />}
						{rows?.map((row) => (
							<GenericTableRow key={row.id}>
								<GenericTableCell truncate>{formatDate(row.ts)}</GenericTableCell>
								<GenericTableCell truncate>{row.event}</GenericTableCell>
								<GenericTableCell truncate title={row.domain}>
									{row.domain}
								</GenericTableCell>
								<GenericTableCell truncate>{row.room}</GenericTableCell>
								<GenericTableCell truncate>{row.outcome}</GenericTableCell>
								<GenericTableCell truncate title={row.details}>
									{row.details}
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
				<FilterBarSearch
					placeholder={t('XMPP_Security_Events_Search_Domain')}
					value={domain}
					onChange={(event) => setDomain(event.target.value)}
				/>
				<FilterBarFilters>
					<Select
						aria-label={t('XMPP_Security_Event')}
						options={typeOptions}
						value={type}
						onChange={(value) => setType(value)}
					/>
					<InputBox
						type='date'
						aria-label={t('Start_Date')}
						value={startDate}
						onChange={(event) => {
							setStartDate((event.target as HTMLInputElement).value);
							setPreset(null);
						}}
					/>
					<InputBox
						type='date'
						aria-label={t('End_Date')}
						value={endDate}
						onChange={(event) => {
							setEndDate((event.target as HTMLInputElement).value);
							setPreset(null);
						}}
					/>
					<DateRangePicker
						defaultSelectedKey='today'
						value={preset}
						onPresetChange={setPreset}
						onChange={(range) => {
							setStartDate(range.start);
							setEndDate(range.end);
						}}
					/>
				</FilterBarFilters>
			</FilterBar>
			{renderContent()}
		</>
	);
};

export default XmppSecurityEventsTable;
