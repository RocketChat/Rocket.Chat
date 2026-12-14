import { isGETLivechatQueueParams } from '@rocket.chat/rest-typings';

import { API } from '../..';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { findQueueMetrics } from './lib/queue';

API.v1.addRoute(
	'livechat/queue',
	{ authRequired: true, permissionsRequired: ['view-l-room'], validateParams: isGETLivechatQueueParams },
	{
		async get() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();
			const { agentId, includeOfflineAgents, departmentId } = this.queryParams;
			const users = await findQueueMetrics({
				agentId,
				includeOfflineAgents: includeOfflineAgents === 'true',
				departmentId,
				pagination: {
					offset,
					count,
					sort,
				},
			});

			return API.v1.success(users);
		},
	},
);
