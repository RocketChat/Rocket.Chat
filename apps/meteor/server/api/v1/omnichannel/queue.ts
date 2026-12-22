import {
	ajv,
	isGETLivechatQueueParams,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { findQueueMetrics } from './lib/queue';

const livechatQueueEndpoints = API.v1.get(
	'livechat/queue',
	{
		summary: 'Get Livechat Queue',
		tags: ['Livechat'],
		description: `Permission required: \`view-l-room\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.4.0             | Added       |`,
		examples: {
			query: {
				offset: 50,
				count: 25,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							queue: [
								{
									chats: 1,
									user: {
										_id: 'CaevAPDbXN252kyXa',
										username: 'marcos.defendi',
										status: 'online',
									},
									department: {
										_id: '457diLwcQMmdpaTjo',
										name: 'Department 1',
									},
								},
								{
									chats: 2,
									user: {
										_id: 'CaevAPDbXN252kyXa',
										username: 'marcos.defendi',
										status: 'online',
									},
									department: {
										_id: '5mt9oEtQxuMMH23Co',
										name: 'Department 2',
									},
								},
							],
							count: 2,
							offset: 0,
							total: 2,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			departmentId: 'The department ID.',
			agentId: 'The agent ID.',
			includeOfflineAgents: 'Whether you want to include offline agents or not.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		permissionsRequired: ['view-l-room'],
		query: isGETLivechatQueueParams,
		response: {
			200: ajv.compile<Awaited<ReturnType<typeof findQueueMetrics>>>({
				type: 'object',
				properties: {
					queue: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								user: {
									type: 'object',
									properties: {
										_id: { type: 'string' },
										username: { type: 'string' },
										status: { type: 'string' },
									},
									additionalProperties: false,
								},
								department: {
									type: 'object',
									properties: {
										_id: { type: 'string' },
										name: { type: 'string' },
									},
									additionalProperties: false,
								},
								chats: { type: 'number' },
							},
							required: ['user', 'chats'],
							additionalProperties: false,
						},
					},
					count: { type: 'number' },
					offset: { type: 'number' },
					total: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['queue', 'count', 'offset', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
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
);

type LivechatQueueEndpoints = ExtractRoutesFromAPI<typeof livechatQueueEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatQueueEndpoints {}
}
