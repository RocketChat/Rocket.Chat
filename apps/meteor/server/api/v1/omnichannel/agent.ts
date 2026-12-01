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

import { API } from '../..';
import { hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import { getRequiredDepartment } from '../../../lib/omnichannel/departmentsLib';
import { saveAgentInfo } from '../../../lib/omnichannel/omni-users';
import { RoutingManager } from '../../../lib/omnichannel/RoutingManager';
import { setUserStatusLivechat, allowAgentChangeServiceStatus } from '../../../lib/omnichannel/utils';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { findRoom, findGuest, findAgent, findOpenRoom } from './lib/livechat';

const livechatAgentsEndpoints = API.v1
	.get(
		'livechat/agent.info/:rid/:token',
		{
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
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			body: isPOSTLivechatAgentStatusProps,
			response: {
				200: ajv.compile<{ status: ILivechatAgent['statusLivechat'] }>({
					type: 'object',
					properties: {
						status: { type: 'string', nullable: true },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['success'],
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
