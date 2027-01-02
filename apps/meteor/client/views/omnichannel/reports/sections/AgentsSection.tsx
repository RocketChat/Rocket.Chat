import { Text } from '@rocket.chat/fuselage';
import { useResizeObserver } from '@rocket.chat/fuselage-hooks';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import ChartBesideTable from '../../../../components/dashboards/ChartBesideTable';
import { AgentsTable, BarChart, ReportCard } from '../components';
import { useAgentsSection } from '../hooks';
import { ellipsis } from '../utils/ellipsis';
import { getTopAgents } from '../utils/getTopAgents';

const BREAKPOINT = 768;

export const AgentsSection = () => {
	const { data, sortBy, sortDirection, setSort, ...config } = useAgentsSection();
	const { t } = useTranslation();
	const topAgents = useMemo(() => getTopAgents(data), [data]);

	const { ref, contentBoxSize: { inlineSize: cardWidth = 200 } = {} } = useResizeObserver<HTMLElement>();
	const width = cardWidth * 0.9;
	const wrapped = cardWidth ? cardWidth < BREAKPOINT : false;

	return (
		<ReportCard ref={ref} {...config}>
			<ChartBesideTable
				stacked={wrapped}
				caption={
					<Text is='p' fontScale='p2'>
						{t('Top_5_agents_with_the_most_conversations')}
					</Text>
				}
				chart={
					<BarChart
						data={topAgents}
						maxWidth={wrapped ? width : width / 2}
						height={360}
						indexBy='label'
						keys={['value']}
						margins={{ top: 40, right: 20, bottom: 48, left: 20 }}
						axis={{
							axisBottom: {
								tickSize: 0,
								tickRotation: 0,
								format: (v) => ellipsis(v, 10),
							},
							axisLeft: {
								tickSize: 0,
								tickRotation: 0,
								tickValues: 4,
							},
						}}
					/>
				}
				table={<AgentsTable data={data} sortBy={sortBy} sortDirection={sortDirection} setSort={setSort} />}
			/>
		</ReportCard>
	);
};
