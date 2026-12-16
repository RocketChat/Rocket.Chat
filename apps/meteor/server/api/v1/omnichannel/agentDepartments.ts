import type { ILivechatDepartmentAgents } from '@rocket.chat/core-typings';
import {
	ajv,
	isGETLivechatAgentsAgentIdDepartmentsParams,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { findAgentDepartments } from './lib/agents';

const livechatAgentDepartmentsEndpoints = API.v1.get(
	'livechat/agents/:agentId/departments',
	{
		authRequired: true,
		permissionsRequired: ['view-l-room'],
		query: isGETLivechatAgentsAgentIdDepartmentsParams,
		response: {
			200: ajv.compile<{ departments: (ILivechatDepartmentAgents & { departmentName: string })[] }>({
				type: 'object',
				properties: {
					departments: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								_id: { type: 'string' },
								agentId: { type: 'string' },
								departmentId: { type: 'string' },
								departmentName: { type: 'string' },
								username: { type: 'string' },
								count: { type: 'number' },
								order: { type: 'number' },
								departmentEnabled: { type: 'boolean' },
								_updatedAt: { type: 'string' },
							},
							required: ['_id', 'agentId', 'departmentId'],
							additionalProperties: false,
						},
					},
					success: { type: 'boolean', enum: [true] },
				},
				required: ['departments', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const departments = await findAgentDepartments({
			enabledDepartmentsOnly: this.queryParams.enabledDepartmentsOnly && this.queryParams.enabledDepartmentsOnly === 'true',
			agentId: this.urlParams.agentId,
		});

		return API.v1.success(departments);
	},
);

type LivechatAgentDepartmentsEndpoints = ExtractRoutesFromAPI<typeof livechatAgentDepartmentsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAgentDepartmentsEndpoints {}
}
