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
