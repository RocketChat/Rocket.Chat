import type { ILivechatDepartment } from '@rocket.chat/core-typings';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

import { omnichannelQueryKeys } from '../../../../lib/queryKeys';
import CounterContainer from '../counter/CounterContainer';

const overviewInitalValue = {
	title: '',
	value: '-',
};

type AgentsOverviewChartsProps = {
	departmentId: ILivechatDepartment['_id'];
	dateRange: { start: string; end: string };
};

const initialData = [overviewInitalValue, overviewInitalValue, overviewInitalValue];

const AgentsOverview = ({ departmentId, dateRange }: AgentsOverviewChartsProps) => {
	const getAgentsProductivityTotals = useEndpoint('GET', '/v1/livechat/analytics/dashboards/agents-productivity-totalizers');
	const { data = initialData } = useQuery({
		queryKey: omnichannelQueryKeys.analytics.agentsProductivityTotals(departmentId, dateRange),
		queryFn: async () => {
			const { totalizers } = await getAgentsProductivityTotals({ departmentId, ...dateRange });
			return totalizers;
		},
	});

	return <CounterContainer totals={data} />;
};

export default AgentsOverview;
