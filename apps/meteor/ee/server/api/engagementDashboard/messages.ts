import type { IDirectMessageRoom, IRoom } from '@rocket.chat/core-typings';
import {
	ajv,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../../server/api';
import { isDateRangeParams, transformDatesForAPI } from '../../lib/engagementDashboard/date';
import {
	findWeeklyMessagesSentData,
	findMessagesSentOrigin,
	findTopFivePopularChannelsByMessageSentQuantity,
} from '../../lib/engagementDashboard/messages';

const weeklyDataResponseSchema = ajv.compile<{
	days: { day: Date; messages: number }[];
	period: { count: number; variation: number };
	yesterday: { count: number; variation: number };
}>({
	type: 'object',
	properties: {
		days: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					day: { type: 'string', format: 'date-time' },
					messages: { type: 'number' },
				},
				required: ['day', 'messages'],
				additionalProperties: false,
			},
		},
		period: {
			type: 'object',
			properties: {
				count: { type: 'number' },
				variation: { type: 'number' },
			},
			required: ['count', 'variation'],
			additionalProperties: false,
		},
		yesterday: {
			type: 'object',
			properties: {
				count: { type: 'number' },
				variation: { type: 'number' },
			},
			required: ['count', 'variation'],
			additionalProperties: false,
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['days', 'period', 'yesterday', 'success'],
	additionalProperties: false,
});

const messagesOriginResponseSchema = ajv.compile<{ origins: { t: IRoom['t']; messages: number }[] }>({
	type: 'object',
	properties: {
		origins: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					t: { type: 'string' },
					messages: { type: 'number' },
				},
				required: ['t', 'messages'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['origins', 'success'],
	additionalProperties: false,
});

const topFivePopularChannelsResponseSchema = ajv.compile<{
	channels: {
		t: IRoom['t'];
		messages: number;
		name: IRoom['name'];
		usernames?: IDirectMessageRoom['usernames'];
	}[];
}>({
	type: 'object',
	properties: {
		channels: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					t: { type: 'string' },
					messages: { type: 'number' },
					name: { type: 'string' },
					usernames: { type: 'array', items: { type: 'string' } },
				},
				required: ['t', 'messages'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['channels', 'success'],
	additionalProperties: false,
});

declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'/v1/engagement-dashboard/messages/origin': {
			GET: (params: { start: string; end: string }) => {
				origins: {
					t: IRoom['t'];
					messages: number;
				}[];
			};
		};
		'/v1/engagement-dashboard/messages/top-five-popular-channels': {
			GET: (params: { start: string; end: string }) => {
				channels: {
					t: IRoom['t'];
					messages: number;
					name: IRoom['name'];
					usernames?: IDirectMessageRoom['usernames'];
				}[];
			};
		};
		'/v1/engagement-dashboard/messages/messages-sent': {
			GET: (params: { start: string; end: string }) => {
				days: { day: Date; messages: number }[];
				period: {
					count: number;
					variation: number;
				};
				yesterday: {
					count: number;
					variation: number;
				};
			};
		};
	}
}

API.v1.get(
	'engagement-dashboard/messages/messages-sent',
	{
		summary: 'Get Number of Sent Messages',
		tags: ['Messages Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve the number of messages sent daily during a specific period.

Permission required: \`view-engagement-dashboard\` 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.1.0            | Unknown query parameters return \`400\`. Validation error messages changed. |
|3.1.0            | Added       |`,
		examples: {
			query: {
				start: '2023-10-29T14:48:00.000Z',
				end: '2023-11-05T14:48:00.000Z',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							days: [
								{
									day: '2023-05-22T00:00:00.000Z',
									messages: 22,
								},
								{
									day: '2023-05-21T00:00:00.000Z',
									messages: 5,
								},
							],
							period: {
								count: 760,
								variation: 716,
							},
							yesterday: {
								count: 101,
								variation: 82,
							},
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			start: 'The start date as an ISO 8601 date-time string, for example `2023-10-29T14:48:00.000Z`. Required.',
			end: 'The end date as an ISO 8601 date-time string, for example `2023-11-05T14:48:00.000Z`. Required.',
		},
		authRequired: true,
		permissionsRequired: ['view-engagement-dashboard'],
		license: ['engagement-dashboard'],
		query: isDateRangeParams,
		response: {
			200: weeklyDataResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start, end } = this.queryParams;

		const data = await findWeeklyMessagesSentData(transformDatesForAPI(start, end));
		return API.v1.success(data);
	},
);

API.v1.get(
	'engagement-dashboard/messages/origin',
	{
		summary: 'Get Origin of Message Sent',
		tags: ['Messages Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Get the origin of messages sent during a specific period. It highlights the number of messages sent in private channels, private chats, and public channels.

Permission required: \`view-engagement-dashboard\` 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.1.0            | Unknown query parameters return \`400\`. Validation error messages changed. |
|3.1.0            | Added       |`,
		examples: {
			query: {
				start: '2023-10-29T14:48:00.000Z',
				end: '2023-11-05T14:48:00.000Z',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							origins: [
								{
									messages: 7302,
									t: 'c',
								},
								{
									messages: 1147,
									t: 'd',
								},
								{
									messages: 122,
									t: 'p',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			start: 'The start date as an ISO 8601 date-time string, for example `2023-10-29T14:48:00.000Z`. Required.',
			end: 'The end date as an ISO 8601 date-time string, for example `2023-11-05T14:48:00.000Z`. Required.',
		},
		authRequired: true,
		permissionsRequired: ['view-engagement-dashboard'],
		license: ['engagement-dashboard'],
		query: isDateRangeParams,
		response: {
			200: messagesOriginResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start, end } = this.queryParams;

		const data = await findMessagesSentOrigin(transformDatesForAPI(start, end));
		return API.v1.success(data);
	},
);

API.v1.get(
	'engagement-dashboard/messages/top-five-popular-channels',
	{
		summary: 'Get the Most Popular Channels',
		tags: ['Messages Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieves the top 5 popular channels in your workspace by the number of messages sent. It highlights the number of messages sent in private channels, private chats, and public channels. 

Permission required: \`view-engagement-dashboard\` 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.1.0            | Unknown query parameters return \`400\`. Validation error messages changed. |
|3.1.0            | Added       |`,
		examples: {
			query: {
				start: '2023-10-29T14:48:00.000Z',
				end: '2023-11-05T14:48:00.000Z',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							channels: [
								{
									messages: 727,
									t: 'd',
									usernames: ['google-calendar.bot', 'pavi.kim'],
								},
								{
									messages: 26,
									t: 'd',
									usernames: ['fun.baek', 'google-calendar.bot'],
								},
								{
									messages: 2,
									t: 'd',
									usernames: ['test.test', 'rocket.cat'],
								},
								{
									messages: 1,
									t: 'd',
									usernames: ['ria.mit', 'rocket.cat'],
								},
								{
									messages: 1,
									t: 'd',
									usernames: ['janna.coelho', 'rocket.cat'],
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			start: 'The start date as an ISO 8601 date-time string, for example `2023-10-29T14:48:00.000Z`. Required.',
			end: 'The end date as an ISO 8601 date-time string, for example `2023-11-05T14:48:00.000Z`. Required.',
		},
		authRequired: true,
		permissionsRequired: ['view-engagement-dashboard'],
		license: ['engagement-dashboard'],
		query: isDateRangeParams,
		response: {
			200: topFivePopularChannelsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start, end } = this.queryParams;

		const data = await findTopFivePopularChannelsByMessageSentQuantity(transformDatesForAPI(start, end));
		return API.v1.success(data);
	},
);
