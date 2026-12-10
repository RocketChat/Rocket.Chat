import type { IAuditServerAppActor, IAuditServerSystemActor, IAuditServerUserActor } from '@rocket.chat/core-typings';
import { Button, ButtonGroup, Field, FieldLabel, FieldRow, Pagination } from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import {
	GenericTable,
	GenericTableBody,
	GenericTableCell,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableLoadingRow,
	GenericTableRow,
	usePaginatedQuery,
	usePagination,
	GenericNoResults,
} from '@rocket.chat/ui-client';
import { useEndpoint, useSetModal } from '@rocket.chat/ui-contexts';
import { format } from 'date-fns/format';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import SecurityLogDisplayModal from './SecurityLogDisplayModal';
import { SettingSelect } from './SettingSelect';
import DateRangePicker from './forms/DateRangePicker';
import TableIdentityCell from '../../../components/TableCells/TableIdentityCell';
import SecurityLogsFilters from '../layout/SecurityLogsFilters';
import type { DateRange } from '../utils/dateRange';
import { getTypeTranslation } from '../utils/getAppTypeTranslation';

const SecurityLogsTable = () => {
	const { t } = useTranslation();
	const [setting, setSetting] = useState('');

	const setModal = useSetModal();

	const [dateRange, setDateRange] = useState<DateRange>(() => ({
		start: undefined,
		end: undefined,
	}));

	const [query, setQuery] = useState({
		start: new Date(0).toISOString(),
		end: new Date().toISOString(),
		settingId: '',
	});

	const queryKey = ['audit.settings', query];
	const {
		current,
		itemsPerPage,
		setItemsPerPage: onSetItemsPerPage,
		setCurrent: onSetCurrent,
		...paginationProps
	} = usePagination({
		resetKey: queryKey,
	});

	const handleClearFilters = () => {
		setSetting('');
		setDateRange({ start: undefined, end: undefined });
		setQuery({
			start: new Date(0).toISOString(),
			end: new Date().toISOString(),
			settingId: '',
		});
	};

	const handleApplyFilters = () => {
		const { start, end } = dateRange;
		setQuery({
			start: start?.toISOString() ?? new Date(0).toISOString(),
			end: end?.toISOString() ?? new Date().toISOString(),
			settingId: setting,
		});
	};

	const handleItemClick = ({
		actor,
		timestamp,
		setting,
		changedFrom,
		changedTo,
	}: {
		actor: IAuditServerUserActor | IAuditServerSystemActor | IAuditServerAppActor;
		timestamp: string;
		setting: unknown;
		changedFrom: string;
		changedTo: string;
	}) => {
		setModal(
			<SecurityLogDisplayModal
				timestamp={timestamp}
				actor={actor}
				setting={String(setting)}
				changedFrom={changedFrom}
				changedTo={changedTo}
				onCancel={() => setModal(null)}
			/>,
		);
	};

	const getAudits = useEndpoint('GET', '/v1/audit.settings');

	const { data, isLoading, isSuccess } = usePaginatedQuery({
		query: {
			queryKey,
			queryFn: (page) => getAudits({ ...query, ...page }),
		},
		itemsKey: 'events',
		offset: current,
		count: itemsPerPage,
	});

	return (
		<>
			<SecurityLogsFilters
				range={
					<Field>
						<FieldLabel>{t('Date')}</FieldLabel>
						<FieldRow>
							<DateRangePicker value={dateRange} onChange={setDateRange} />
						</FieldRow>
					</Field>
				}
				setting={
					<Field>
						<FieldLabel>{t('Setting')}</FieldLabel>
						<FieldRow>
							<SettingSelect value={setting} onChange={setSetting} />
						</FieldRow>
					</Field>
				}
				actions={
					<ButtonGroup>
						<Button variant='secondary' onClick={handleClearFilters}>
							{t('Clear_filters')}
						</Button>
						<Button variant='primary' onClick={handleApplyFilters}>
							{t('Apply_filters')}
						</Button>
					</ButtonGroup>
				}
			/>

			{isLoading && (
				<GenericTable>
					<GenericTableHeader>
						<GenericTableHeaderCell>{t('Actor')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Timestamp')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Setting')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Changed_from')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Changed_to')}</GenericTableHeaderCell>
					</GenericTableHeader>
					<GenericTableBody>
						<GenericTableLoadingRow cols={5} />
					</GenericTableBody>
				</GenericTable>
			)}
			{isSuccess && data.total === 0 && (
				<GenericNoResults
					title={t('No_results_found')}
					description={t('Try_different_filters')}
					buttonTitle={t('Clear_filters')}
					buttonAction={handleClearFilters}
				/>
			)}
			{isSuccess && data.total > 0 && (
				<GenericTable striped>
					<GenericTableHeader>
						<GenericTableHeaderCell>{t('Actor')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Timestamp')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Setting')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Changed_from')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('Changed_to')}</GenericTableHeaderCell>
					</GenericTableHeader>
					<GenericTableBody>
						{data.events.map((item) => {
							const setting = item.data.find((item) => item.key === 'id')?.value;
							const previousValue = item.data.find((item) => item.key === 'previous')?.value ?? t('Empty');
							const currentValue = item.data.find((item) => item.key === 'current')?.value ?? t('Empty');
							const previous = typeof previousValue === 'object' ? JSON.stringify(previousValue) : String(previousValue);
							const current = typeof currentValue === 'object' ? JSON.stringify(currentValue) : String(currentValue);
							return (
								<GenericTableRow
									key={item._id}
									role='link'
									action
									tabIndex={0}
									onClick={() =>
										handleItemClick({
											actor: item.actor,
											timestamp: item.ts,
											setting,
											changedFrom: previous,
											changedTo: current,
										})
									}
								>
									<GenericTableCell truncate>
										<TableIdentityCell
											media={item.actor.type === 'user' && <UserAvatar size='x24' userId={item.actor._id} />}
											title={item.actor.type === 'user' ? item.actor.username : t(getTypeTranslation(item.actor.type))}
										/>
									</GenericTableCell>
									<GenericTableCell truncate>{format(new Date(item.ts), 'MMMM d yyyy, h:mm:ss a')}</GenericTableCell>
									<GenericTableCell truncate title={setting && String(setting)}>
										{setting && String(setting)}
									</GenericTableCell>
									<GenericTableCell truncate>{previous}</GenericTableCell>
									<GenericTableCell truncate>{current}</GenericTableCell>
								</GenericTableRow>
							);
						})}
					</GenericTableBody>
				</GenericTable>
			)}
			<Pagination
				divider
				current={current}
				itemsPerPage={itemsPerPage}
				count={data?.total || 0}
				onSetItemsPerPage={onSetItemsPerPage}
				onSetCurrent={onSetCurrent}
				{...paginationProps}
			/>
		</>
	);
};

export default SecurityLogsTable;
