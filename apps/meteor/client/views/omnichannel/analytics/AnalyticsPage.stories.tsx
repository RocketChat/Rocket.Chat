import type { StoryObj, Meta } from '@storybook/react';

import { appRoot } from '../../../stories/appRoot';
import AnalyticsPage from './AnalyticsPage';

export default {
	component: AnalyticsPage,
	parameters: {
		layout: 'fullscreen',
		controls: { hideNoControlsWarning: true },
		...appRoot((root) =>
			root
				.withJohnDoe()
				.withEndpoint('GET', '/v1/livechat/department', () => ({ departments: [], count: 0, offset: 0, total: 0 }))
				.withEndpoint('GET', '/v1/livechat/analytics/overview', () => [
					{ title: 'Total_conversations', value: 128 },
					{ title: 'Open_conversations', value: 12 },
					{ title: 'On_Hold_conversations', value: 3 },
					{ title: 'Total_messages', value: 2048 },
					{ title: 'Busiest_day', value: 'Monday' },
					{ title: 'Conversations_per_day', value: '18.29' },
				])
				.withEndpoint('GET', '/v1/livechat/analytics/agent-overview', () => ({
					head: [{ name: 'Agent' }, { name: 'Total_conversations' }],
					data: [
						{ name: 'john.doe', value: 64 },
						{ name: 'jane.doe', value: 48 },
					],
				}))
				.withEndpoint('GET', '/v1/livechat/analytics/dashboards/charts-data', () => ({
					chartLabel: 'Total_conversations',
					dataLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
					dataPoints: [18, 22, 25, 19, 30, 8, 6],
				})),
		),
	},
} satisfies Meta<typeof AnalyticsPage>;

export const Default: StoryObj<typeof AnalyticsPage> = {
	name: 'AnalyticsPage',
};
