import type { ILivechatDepartmentAgents } from '@rocket.chat/core-typings';
import {
	ajv,
	isGETLivechatAgentsAgentIdDepartmentsParams,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import * as z from 'zod';

import { API } from '../..';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { documentedParameters } from '../../lib/documentedParameters';
import { findAgentDepartments } from './lib/agents';

const livechatAgentDepartmentsEndpoints = API.v1.get(
	'livechat/agents/:agentId/departments',
	{
		summary: 'Get Agent Departments',
		tags: ['Omnichannel Agent Stats'],
		description: `Returns the departments associated with an agent.
Permission required: \`view-l-room\``,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							departments: [
								{
									_id: 'R34ZLL6wxDuk4S29G',
									agentId: 'XycfA5CetCPuEjqxw',
									departmentId: 'CAJioQNAvLnYWTy8i',
									_updatedAt: '2021-06-29T16:09:12.897Z',
									count: 0,
									departmentEnabled: true,
									order: 0,
									username: 'kim.baek',
								},
								{
									_id: '4TnnwbRsBY2upkzjp',
									agentId: 'XycfA5CetCPuEjqxw',
									departmentId: 'GgYvrkAF63aeQmsh4',
									_updatedAt: '2021-06-29T16:09:12.918Z',
									count: 0,
									departmentEnabled: true,
									order: 0,
									username: 'kim.baek',
								},
								{
									_id: 'wJTwJsAxRcZ8nc9sB',
									agentId: 'XycfA5CetCPuEjqxw',
									departmentId: 'Yi87Ju7eTHiZQ7CJt',
									_updatedAt: '2021-06-29T16:09:12.937Z',
									count: 0,
									departmentEnabled: false,
									order: 0,
									username: 'kim.baek',
								},
								{
									_id: 'ccjbvLEREZ6vwjBFk',
									agentId: 'XycfA5CetCPuEjqxw',
									departmentId: 'sLYp3ry7CRizaP3rJ',
									_updatedAt: '2021-06-29T16:09:12.956Z',
									count: 0,
									departmentEnabled: false,
									order: 0,
									username: 'kim.baek',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		params: documentedParameters({ agentId: z.string().describe('The agent ID.') }),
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
