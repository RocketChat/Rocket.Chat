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
