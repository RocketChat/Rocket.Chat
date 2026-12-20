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
			summary: 'Get Agent Average Service Time',
			tags: ['Omnichannel Agent Stats'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Gives the average service time (in seconds) for each agent.
Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					count: 25,
					offset: 50,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								agents: [
									{
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'kim.jane',
										averageServiceTimeInSeconds: 1106183,
									},
									{
										_id: 'CkCPNcvsvCDfmWLqC',
										username: 'byu.baek',
										averageServiceTimeInSeconds: 2059,
									},
									{
										_id: 'CkCPNcvsvCDfmWLqC',
										username: 'doe.john',
										averageServiceTimeInSeconds: 83303,
									},
								],
								count: 3,
								offset: 0,
								total: 3,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'Accepted for compatibility; not used by this endpoint.',
				start: 'The start date.',
				end: 'The end date.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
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
			summary: 'Get Agent Total Service Time',
			tags: ['Omnichannel Agent Stats'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Gives the total service time sorted by agent.
Permission required: \`view-livechat-manager\`

**Service time** means how long time the agent is online and available. It does not mean how long time the agent was busy answering chats.`,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								agents: [
									{
										chats: 3,
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'kim.baeko',
										serviceTimeDuration: 331,
									},
									{
										chats: 4,
										_id: 'CkCPNcvsvCDfmWLqC',
										username: 'han.jun',
										serviceTimeDuration: 823,
									},
									{
										chats: 4,
										_id: 'CkCPNcvsvCDfmWLqC',
										username: 'doe.john',
										serviceTimeDuration: 333,
									},
								],
								count: 3,
								offset: 0,
								total: 3,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'Accepted for compatibility; not used by this endpoint.',
				start: 'The start date.',
				end: 'The end date.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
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
			summary: 'Get History of Agents Available for Service',
			tags: ['Omnichannel Agent Stats'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Return the list of agents and their available time for the provided time frame.
Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					fullReport: true,
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								agents: [
									{
										serviceHistory: [
											{
												startedAt: '2021-11-24T08:35:49.058Z',
												stoppedAt: '2021-11-24T08:41:32.721Z',
											},
											{
												startedAt: '2021-11-24T08:51:15.623Z',
												stoppedAt: '2021-11-24T08:53:59.707Z',
											},
											{
												startedAt: '2021-11-24T08:55:45.128Z',
												stoppedAt: '2021-11-24T08:55:45.214Z',
											},
											{
												startedAt: '2021-11-24T16:56:35.486Z',
												stoppedAt: '2021-11-24T17:05:56.611Z',
											},
											{
												startedAt: '2021-11-24T17:20:26.066Z',
												stoppedAt: '2021-11-24T18:29:59.000Z',
											},
										],
										availableTimeInSeconds: 2115334,
										username: 'doe.john',
									},
									{
										serviceHistory: [
											{
												startedAt: '2022-02-06T09:45:26.476Z',
												stoppedAt: '2022-02-06T09:45:27.499Z',
											},
											{
												startedAt: '2022-02-06T09:45:28.083Z',
												stoppedAt: '2022-02-06T09:45:28.663Z',
											},
											{
												startedAt: '2022-02-06T09:45:29.117Z',
												stoppedAt: '2022-02-06T09:45:29.672Z',
											},
											{
												startedAt: '2022-02-06T09:45:30.129Z',
												stoppedAt: '2022-02-06T09:45:30.534Z',
											},
											{
												startedAt: '2022-02-06T09:45:30.923Z',
												stoppedAt: '2022-02-06T09:45:31.714Z',
											},
											{
												startedAt: '2022-02-06T09:45:39.037Z',
												stoppedAt: '2022-02-06T09:45:41.680Z',
											},
										],
										availableTimeInSeconds: 7586,
										username: 'white.chris',
									},
									{
										serviceHistory: [
											{
												startedAt: '2021-12-27T13:25:44.459Z',
												stoppedAt: '2021-12-27T13:27:11.208Z',
											},
										],
										availableTimeInSeconds: 1508,
										username: 'max.yui',
									},
								],
								count: 3,
								offset: 0,
								total: 3,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'Accepted for compatibility; not used by this endpoint.',
				start: 'The start date.',
				end: 'The end date.',
				fullReport:
					'If set to true, it shares the service history which will contain more granular data such as the time of the day the agent was available.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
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
