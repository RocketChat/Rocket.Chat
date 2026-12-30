import { Authorization } from '@rocket.chat/core-services';
import type { ILivechatAgent } from '@rocket.chat/core-typings';
import { ILivechatAgentStatus } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import {
	ajv,
	isGETAgentNextToken,
	isPOSTLivechatAgentSaveInfoParams,
	isPOSTLivechatAgentStatusProps,
	POSTLivechatAgentSaveInfoSuccessResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import * as z from 'zod';

import { API } from '../..';
import { hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import { getRequiredDepartment } from '../../../lib/omnichannel/departmentsLib';
import { saveAgentInfo } from '../../../lib/omnichannel/omni-users';
import { RoutingManager } from '../../../lib/omnichannel/RoutingManager';
import { setUserStatusLivechat, allowAgentChangeServiceStatus } from '../../../lib/omnichannel/utils';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { documentedParameters } from '../../lib/documentedParameters';
import { findRoom, findGuest, findAgent, findOpenRoom } from './lib/livechat';

const livechatAgentsEndpoints = API.v1
	.get(
		'livechat/agent.info/:rid/:token',
		{
			summary: 'Get Agent Information',
			tags: ['Omnichannel Agents'],
			description:
				'Get the Livechat agent data according to the path variables. To get the `rid` and `token` values, call the <a href="https://docs.rocket.chat/apidocs/get-rooms" target="_blank">Get Rooms</a> endpoint to retrieve the details of all rooms.',
			examples: {
				params: {
					rid: 'zRAeTszXor8CCPceB',
					token: 'iNKE8a6k6cjbqWhWd',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								agent: {
									_id: 'XycfA5CetCPuEjqxw',
									emails: [
										{
											address: 'agent@rocket.chat',
											verified: true,
										},
									],
									status: 'online',
									name: 'testAgent',
									username: 'test.agent',
									livechat: {
										maxNumberSimultaneousChat: '5',
									},
								},
								success: true,
							},
						},
					},
				},
			},
			params: documentedParameters({ rid: z.string().describe('The room ID.'), token: z.string().describe('The visitor token.') }),
			response: {
				200: ajv.compile<{ agent: ILivechatAgent | { hiddenInfo: boolean } }>({
					type: 'object',
					properties: {
						agent: { type: 'object' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['agent', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const visitor = await findGuest(this.urlParams.token);
			if (!visitor) {
				throw new Error('invalid-token');
			}

			const room = await findRoom(this.urlParams.token, this.urlParams.rid);
			if (!room) {
				throw new Error('invalid-room');
			}

			const agent = room?.servedBy && (await findAgent(room.servedBy._id));
			if (!agent) {
				throw new Error('invalid-agent');
			}

			return API.v1.success({ agent });
		},
	)
	.get(
		'livechat/agent.next/:token',
		{
			summary: 'Get Next Agent Information',
			tags: ['Omnichannel Agents'],
			description:
				'Get information about the next available agent for an incoming conversation. This endpoint returns the available agents who have not been assigned to any chat yet. To get the `token` value, call the <a href="https://docs.rocket.chat/apidocs/get-rooms" target="_blank">Get Rooms</a> endpoint to retrieve the details of all rooms.',
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								agent: {
									_id: '7Gm3PoFCJWTCJ68XR',
									emails: [
										{
											address: 'agent@rocket.chat',
											verified: true,
										},
									],
									name: 'Livechat Agent',
									username: 'livechat.agent',
								},
								success: true,
							},
						},
					},
				},
			},
			params: documentedParameters({ token: z.string().describe('The visitor token.') }),
			query: isGETAgentNextToken,
			response: {
				200: ajv.compile<{ agent?: ILivechatAgent | { hiddenInfo: boolean } }>({
					type: 'object',
					properties: {
						agent: { type: 'object' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { token } = this.urlParams;
			const room = await findOpenRoom(token, undefined, this.userId);
			if (room) {
				return API.v1.success({});
			}

			let { department } = this.queryParams;
			if (!department) {
				const requireDepartment = await getRequiredDepartment();
				if (requireDepartment) {
					department = requireDepartment._id;
				}
			}

			const agentData = await RoutingManager.getNextAgent(department);
			if (!agentData) {
				throw new Error('agent-not-found');
			}

			const agent = await findAgent(agentData.agentId);
			if (!agent) {
				throw new Error('invalid-agent');
			}

			return API.v1.success({ agent });
		},
	)
	.post(
		'livechat/agent.status',
		{
			summary: 'Update Agent Status',
			tags: ['Omnichannel Agents'],
			description: `Update the agent's livechat status. If the agent is available, using this endpoint will set the status as unavailable, and vice versa. Permission required: \`view-l-room\`. 
If you want to update the status of another agent, you need the \`manage-livechat-agents\` permission. If you have configured business hours, the agent status cannot be updated outside of business hours.`,
			examples: {
				body: {
					'Example 1': {
						value: {
							agentId: 'J6Q87AnWP5aNc9xhx',
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								status: 'not-available',
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			body: isPOSTLivechatAgentStatusProps,
			response: {
				200: ajv.compile<{ status: ILivechatAgent['statusLivechat'] }>({
					type: 'object',
					properties: {
						status: { type: 'string' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['status', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const { status, agentId: inputAgentId } = this.bodyParams;

			const agentId = inputAgentId || this.userId;

			const agent = await Users.findOneAgentById<Pick<ILivechatAgent, 'status' | 'statusLivechat' | 'active'>>(agentId, {
				projection: {
					status: 1,
					statusLivechat: 1,
					active: 1,
				},
			});
			if (!agent) {
				return API.v1.notFound('Agent not found');
			}

			if (!agent.active) {
				return API.v1.failure('error-user-deactivated');
			}

			const newStatus: ILivechatAgentStatus =
				status ||
				(agent.statusLivechat === ILivechatAgentStatus.AVAILABLE ? ILivechatAgentStatus.NOT_AVAILABLE : ILivechatAgentStatus.AVAILABLE);
			if (newStatus === agent.statusLivechat) {
				return API.v1.success({ status: agent.statusLivechat });
			}

			const canChangeStatus = await allowAgentChangeServiceStatus(newStatus, agentId);

			if (agentId !== this.userId) {
				if (!(await hasPermissionAsync(this.user, 'manage-livechat-agents'))) {
					return API.v1.forbidden();
				}

				// Silent fail for admins when BH is closed
				// Next version we'll update this to return an error
				// And update the FE accordingly
				if (canChangeStatus) {
					await setUserStatusLivechat(agentId, newStatus);
					return API.v1.success({ status: newStatus });
				}

				return API.v1.success({ status: agent.statusLivechat });
			}

			if (!canChangeStatus) {
				return API.v1.failure('error-business-hours-are-closed');
			}

			await setUserStatusLivechat(agentId, newStatus);

			return API.v1.success({ status: newStatus });
		},
	)
	.post(
		'livechat/agents.saveInfo',
		{
			summary: 'Update Agent Info',
			tags: ['Omnichannel Agents'],
			description: `Update an Omnichannel agent's information. Permission required: \`manage-livechat-agents\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|7.11.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							agentId: '4zqiF9BSWmBTe6yvt',
							agentData: {},
							agentDepartments: [''],
						},
					},
				},
			},
			response: {
				200: POSTLivechatAgentSaveInfoSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-agents'],
			body: isPOSTLivechatAgentSaveInfoParams,
		},
		async function action() {
			const { agentId, agentData, agentDepartments } = this.bodyParams;

			if (!(await Authorization.hasAnyRole(agentId, ['livechat-agent']))) {
				return API.v1.failure('error-user-is-not-agent');
			}

			await saveAgentInfo(agentId, agentData, agentDepartments);

			return API.v1.success();
		},
	);

// The livechat widget (packages/livechat) reads these routes' types from rest-typings, so they keep their declaration there.
type LivechatAgentsEndpoints = Omit<
	ExtractRoutesFromAPI<typeof livechatAgentsEndpoints>,
	'/v1/livechat/agent.info/:rid/:token' | '/v1/livechat/agent.next/:token'
>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAgentsEndpoints {}
}
