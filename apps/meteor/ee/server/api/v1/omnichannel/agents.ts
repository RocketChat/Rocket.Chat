import type { IServiceHistory } from '@rocket.chat/core-typings';
import {
	ajv,
	isLivechatAnalyticsAgentsTotalServiceTimeProps,
	isLivechatAnalyticsAgentsAverageServiceTimeProps,
	isLivechatAnalyticsAgentsAvailableForServiceHistoryProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import {
	findAllAverageServiceTimeAsync,
	findAllServiceTimeAsync,
	findAvailableServiceTimeHistoryAsync,
} from '../../../../../server/lib/omnichannel/analytics/agents';

const agentsAnalyticsResponse = <TAgent>(agent: { properties: Record<string, unknown>; required: string[] }) =>
	ajv.compile<PaginatedResult<{ agents: TAgent[] }>>({
		type: 'object',
		properties: {
			agents: {
				type: 'array',
				items: { type: 'object', ...agent, additionalProperties: false },
			},
			count: { type: 'number' },
			offset: { type: 'number' },
			total: { type: 'number' },
			success: { type: 'boolean', enum: [true] },
		},
		required: ['agents', 'count', 'offset', 'total', 'success'],
		additionalProperties: false,
	});

const livechatAnalyticsAgentsEndpoints = API.v1
	.get(
		'livechat/analytics/agents/average-service-time',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsAgentsAverageServiceTimeProps,
			license: ['livechat-enterprise'],
			response: {
				200: agentsAnalyticsResponse<{
					_id: string;
					username?: string;
					name?: string;
					active?: boolean;
					averageServiceTimeInSeconds: number;
				}>({
					properties: {
						_id: { type: 'string' },
						username: { type: 'string' },
						name: { type: 'string' },
						active: { type: 'boolean' },
						averageServiceTimeInSeconds: { type: 'number' },
					},
					required: ['_id', 'averageServiceTimeInSeconds'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { agents, total } = await findAllAverageServiceTimeAsync({
				start: startDate,
				end: endDate,
				options: { offset, count },
			});
			return API.v1.success({
				agents,
				count: agents.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/agents/total-service-time',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsAgentsTotalServiceTimeProps,
			license: ['livechat-enterprise'],
			response: {
				200: agentsAnalyticsResponse<{ _id: string; username?: string; chats: number; serviceTimeDuration: number }>({
					properties: {
						_id: { type: 'string' },
						username: { type: 'string' },
						chats: { type: 'number' },
						serviceTimeDuration: { type: 'number' },
					},
					required: ['_id', 'chats', 'serviceTimeDuration'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { agents, total } = await findAllServiceTimeAsync({
				start: startDate,
				end: endDate,
				options: { offset, count },
			});
			return API.v1.success({
				agents,
				count: agents.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/agents/available-for-service-history',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsAgentsAvailableForServiceHistoryProps,
			license: ['livechat-enterprise'],
			response: {
				200: agentsAnalyticsResponse<{ username: string; availableTimeInSeconds: number; serviceHistory?: IServiceHistory[] }>({
					properties: {
						username: { type: 'string' },
						availableTimeInSeconds: { type: 'number' },
						serviceHistory: {
							type: 'array',
							items: {
								type: 'object',
								properties: { startedAt: { type: 'string' }, stoppedAt: { type: 'string' } },
								required: ['startedAt', 'stoppedAt'],
								additionalProperties: false,
							},
						},
					},
					required: ['username', 'availableTimeInSeconds'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { fullReport } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}

			const { agents, total } = await findAvailableServiceTimeHistoryAsync({
				start,
				end,
				fullReport: fullReport === 'true',
				options: { offset, count },
			});
			return API.v1.success({
				agents,
				count: agents.length,
				offset,
				total,
			});
		},
	);

type LivechatAnalyticsAgentsEndpoints = ExtractRoutesFromAPI<typeof livechatAnalyticsAgentsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAnalyticsAgentsEndpoints {}
}
