import type { SelectOption } from '@rocket.chat/fuselage';
import { Select, Field, FieldLabel, FieldRow, Option } from '@rocket.chat/fuselage';
import { Page, PageHeader, PageScrollableContentWithShadow } from '@rocket.chat/ui-client';
import { useId, useMemo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import AgentOverview from './AgentOverview';
import DateRangePicker from './DateRangePicker';
import InterchangeableChart from './InterchangeableChart';
import Overview from './Overview';
import { FilterFields } from '../../../components/FilterBar';
import WrappingOptionLabel from '../../../components/WrappingOptionLabel';
import ChartBesideTable from '../../../components/dashboards/ChartBesideTable';
import DashboardSections from '../../../components/dashboards/DashboardSections';
import AutoCompleteDepartment from '../components/AutoCompleteDepartment';

const useOptions = (type: string): SelectOption[] => {
	const { t } = useTranslation();
	return useMemo(() => {
		if (type === 'Conversations') {
			return [
				['Total_conversations', t('Total_conversations')],
				['Avg_chat_duration', t('Avg_chat_duration')],
				['Total_messages', t('Total_messages')],
			];
		}
		return [
			['Avg_first_response_time', t('Avg_first_response_time')],
			['Best_first_response_time', t('Best_first_response_time')],
			['Avg_response_time', t('Avg_response_time')],
			['Avg_reaction_time', t('Avg_reaction_time')],
		];
	}, [t, type]);
};

const AnalyticsPage = () => {
	const { t } = useTranslation();
	const [type, setType] = useState('Conversations');
	const [department, setDepartment] = useState<string | null>(null);
	const [dateRange, setDateRange] = useState({ start: '', end: '' });
	const [chartName, setChartName] = useState<string | undefined>();
	const typeField = useId();
	const departmentsLabelId = useId();
	const chartField = useId();

	const typeOptions: SelectOption[] = useMemo(
		() => [
			['Conversations', t('Conversations')],
			['Productivity', t('Productivity')],
		],
		[t],
	);

	const graphOptions: SelectOption[] = useOptions(type);

	useEffect(() => {
		setChartName(graphOptions[0][0]);
	}, [graphOptions]);

	return (
		<Page>
			<PageHeader title={t('Analytics')} />
			<PageScrollableContentWithShadow>
				<DashboardSections>
					<DateRangePicker onChange={setDateRange}>
						{({ start, end }) => (
							<FilterFields>
								<Field>
									<FieldLabel htmlFor={typeField}>{t('Type')}</FieldLabel>
									<FieldRow>
										<Select id={typeField} options={typeOptions} value={type} onChange={(value) => setType(String(value))} />
									</FieldRow>
								</Field>
								<Field>
									<FieldLabel id={departmentsLabelId}>{t('Departments')}</FieldLabel>
									<FieldRow>
										<AutoCompleteDepartment
											aria-labelledby={departmentsLabelId}
											value={department || undefined}
											onChange={setDepartment}
											onlyMyDepartments
											withTitle={false}
											renderItem={({ label, ...props }) => <Option {...props} label={<WrappingOptionLabel>{label}</WrappingOptionLabel>} />}
										/>
									</FieldRow>
								</Field>
								{start}
								{end}
							</FilterFields>
						)}
					</DateRangePicker>
					<Overview type={type} dateRange={dateRange} departmentId={department || ''} />
					<ChartBesideTable
						stacked={false}
						caption={
							<Field>
								<FieldLabel htmlFor={chartField}>{t('Chart')}</FieldLabel>
								<FieldRow>
									<Select id={chartField} options={graphOptions} value={chartName} onChange={(value) => setChartName(String(value))} />
								</FieldRow>
							</Field>
						}
						chart={<InterchangeableChart chartName={chartName || ''} departmentId={department || ''} dateRange={dateRange} />}
						table={<AgentOverview type={chartName || ''} dateRange={dateRange} departmentId={department || ''} />}
					/>
				</DashboardSections>
			</PageScrollableContentWithShadow>
		</Page>
	);
};

export default AnalyticsPage;
