import type { SelectOption } from '@rocket.chat/fuselage';
import { Field, FieldLabel, FieldRow, Select, Option } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { Page, PageHeader, PageScrollableContentWithShadow } from '@rocket.chat/ui-client';
import { useQueryClient } from '@tanstack/react-query';
import type { Key } from 'react';
import { useId, useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import DashboardColumns from '../../../components/dashboards/DashboardColumns';
import { getDateRange } from '../../../lib/utils/getDateRange';
import AutoCompleteDepartment from '../components/AutoCompleteDepartment';
import AgentStatusChart from './charts/AgentStatusChart';
import ChatDurationChart from './charts/ChatDurationChart';
import ChatsChart from './charts/ChatsChart';
import ChatsPerAgentChart from './charts/ChatsPerAgentChart';
import ChatsPerDepartmentChart from './charts/ChatsPerDepartmentChart';
import ResponseTimesChart from './charts/ResponseTimesChart';
import AgentsOverview from './overviews/AgentsOverview';
import ChatsOverview from './overviews/ChatsOverview';
import ConversationOverview from './overviews/ConversationOverview';
import ProductivityOverview from './overviews/ProductivityOverview';
import { FilterFields } from '../../../components/FilterBar';
import WrappingOptionLabel from '../../../components/WrappingOptionLabel';
import DashboardSections from '../../../components/dashboards/DashboardSections';
import { omnichannelQueryKeys } from '../../../lib/queryKeys';

const dateRange = getDateRange();

const RealTimeMonitoringPage = () => {
	const { t } = useTranslation();

	const [reloadFrequency, setReloadFrequency] = useState(5);
	const [departmentId, setDepartment] = useState('');
	const departmentsLabelId = useId();
	const updateEveryField = useId();

	const queryClient = useQueryClient();

	const reloadCharts = useStableCallback(() => {
		queryClient.invalidateQueries({ queryKey: omnichannelQueryKeys.analytics.all(departmentId) });
	});

	useEffect(() => {
		const interval = setInterval(reloadCharts, reloadFrequency * 1000);

		return () => {
			clearInterval(interval);
		};
	}, [reloadCharts, reloadFrequency]);

	const reloadOptions = useMemo<SelectOption[]>(
		() => [
			['5', `5 ${t('seconds')}`],
			['10', `10 ${t('seconds')}`],
			['30', `30 ${t('seconds')}`],
			['60', `1 ${t('minute')}`],
		],
		[t],
	);

	return (
		<Page>
			<PageHeader title={t('Real_Time_Monitoring')} />
			<PageScrollableContentWithShadow>
				<DashboardSections>
					<FilterFields>
						<Field>
							<FieldLabel id={departmentsLabelId}>{t('Departments')}</FieldLabel>
							<FieldRow>
								<AutoCompleteDepartment
									aria-labelledby={departmentsLabelId}
									value={departmentId}
									onChange={setDepartment}
									placeholder={t('All')}
									onlyMyDepartments
									withTitle={false}
									renderItem={({ label, ...props }) => <Option {...props} label={<WrappingOptionLabel>{label}</WrappingOptionLabel>} />}
								/>
							</FieldRow>
						</Field>
						<Field>
							<FieldLabel htmlFor={updateEveryField}>{t('Update_every')}</FieldLabel>
							<FieldRow>
								<Select
									id={updateEveryField}
									options={reloadOptions}
									onChange={useStableCallback((val: Key) => setReloadFrequency(Number(val)))}
									value={String(reloadFrequency)}
								/>
							</FieldRow>
						</Field>
					</FilterFields>
					<ConversationOverview departmentId={departmentId} dateRange={dateRange} />
					<DashboardColumns
						gap='x16'
						start={<ChatsChart departmentId={departmentId} dateRange={dateRange} />}
						end={<ChatsPerAgentChart departmentId={departmentId} dateRange={dateRange} />}
					/>
					<ChatsOverview departmentId={departmentId} dateRange={dateRange} />
					<DashboardColumns
						gap='x16'
						start={<AgentStatusChart departmentId={departmentId} />}
						end={<ChatsPerDepartmentChart departmentId={departmentId} dateRange={dateRange} />}
					/>
					<AgentsOverview departmentId={departmentId} dateRange={dateRange} />
					<ChatDurationChart departmentId={departmentId} dateRange={dateRange} />
					<ProductivityOverview departmentId={departmentId} dateRange={dateRange} />
					<ResponseTimesChart departmentId={departmentId} dateRange={dateRange} />
				</DashboardSections>
			</PageScrollableContentWithShadow>
		</Page>
	);
};

export default RealTimeMonitoringPage;
