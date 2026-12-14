import { Field, FieldLabel, FieldRow, Select } from '@rocket.chat/fuselage';
import { useStableCallback, useLocalStorage } from '@rocket.chat/fuselage-hooks';
import type { Dispatch, Key, SetStateAction } from 'react';
import { useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterFields } from '../../../components/FilterBar';
import AutoCompleteAgent from '../components/AutoCompleteAgent';
import AutoCompleteDepartment from '../components/AutoCompleteDepartment';

export type QueueListFilterProps = {
	setFilter: Dispatch<SetStateAction<any>>;
};

export const QueueListFilter = ({ setFilter }: QueueListFilterProps) => {
	const { t } = useTranslation();

	const statusOptions: [string, string][] = [
		['online', t('Online')],
		['offline', t('Include_Offline_Agents')],
	];

	const servedByLabelId = useId();
	const statusField = useId();
	const departmentLabelId = useId();

	const [servedBy, setServedBy] = useLocalStorage('servedBy', 'all');
	const [status, setStatus] = useLocalStorage('status', 'online');
	const [department, setDepartment] = useLocalStorage<string>('department', 'all');

	const handleServedBy = useStableCallback((e: string) => setServedBy(e));
	const handleStatus = useStableCallback((e: Key) => setStatus(e as string));
	const handleDepartment = useStableCallback((e: string) => setDepartment(e));

	useEffect(() => {
		const filters = { status } as {
			status: string;
			servedBy?: string;
			departmentId?: string;
		};

		if (servedBy !== 'all') {
			filters.servedBy = servedBy;
		}
		if (department && department !== 'all') {
			filters.departmentId = department;
		}

		setFilter(filters);
	}, [setFilter, servedBy, status, department]);

	return (
		<FilterFields>
			<Field>
				<FieldLabel id={servedByLabelId}>{t('Served_By')}</FieldLabel>
				<FieldRow>
					<AutoCompleteAgent aria-labelledby={servedByLabelId} haveAll value={servedBy} onChange={handleServedBy} />
				</FieldRow>
			</Field>
			<Field>
				<FieldLabel htmlFor={statusField}>{t('Status')}</FieldLabel>
				<FieldRow>
					<Select id={statusField} options={statusOptions} value={status} onChange={handleStatus} placeholder={t('Status')} />
				</FieldRow>
			</Field>
			<Field>
				<FieldLabel id={departmentLabelId}>{t('Department')}</FieldLabel>
				<FieldRow>
					<AutoCompleteDepartment
						aria-labelledby={departmentLabelId}
						haveAll
						value={department}
						onChange={handleDepartment}
						onlyMyDepartments
					/>
				</FieldRow>
			</Field>
		</FilterFields>
	);
};
