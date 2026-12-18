import type { IUser } from '@rocket.chat/core-typings';
import {
	ajv,
	ajvQuery,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../../server/api';
import { isDateRangeParams, isoDateStringSchema, transformDatesForAPI } from '../../lib/engagementDashboard/date';
import {
	findWeeklyUsersRegisteredData,
	findActiveUsersMonthlyData,
	findBusiestsChatsInADayByHours,
	findBusiestsChatsWithinAWeek,
	findUserSessionsByHourWithinAWeek,
} from '../../lib/engagementDashboard/users';

const isStartDateParams = ajvQuery.compile<{ start: string }>({
	type: 'object',
	properties: {
		start: isoDateStringSchema,
	},
	required: ['start'],
	additionalProperties: false,
});

const newUsersResponseSchema = ajv.compile<{
	days: { day: Date; users: number }[];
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
					users: { type: 'number' },
				},
				required: ['day', 'users'],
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

const activeUsersResponseSchema = ajv.compile<{
	month: { day: number; month: number; year: number; usersList: IUser['_id'][]; users: number }[];
}>({
	type: 'object',
	properties: {
		month: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					day: { type: 'number' },
					month: { type: 'number' },
					year: { type: 'number' },
					usersList: { type: 'array', items: { type: 'string' } },
					users: { type: 'number' },
				},
				required: ['day', 'month', 'year', 'usersList', 'users'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['month', 'success'],
	additionalProperties: false,
});

const hourlyDataResponseSchema = ajv.compile<{ hours: { hour: number; users: number }[] }>({
	type: 'object',
	properties: {
		hours: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					hour: { type: 'number' },
					users: { type: 'number' },
				},
				required: ['hour', 'users'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['hours', 'success'],
	additionalProperties: false,
});

const weeklyChatBusierResponseSchema = ajv.compile<{
	month: { day: number; month: number; year: number; users: number }[];
}>({
	type: 'object',
	properties: {
		month: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					day: { type: 'number' },
					month: { type: 'number' },
					year: { type: 'number' },
					users: { type: 'number' },
				},
				required: ['day', 'month', 'year', 'users'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['month', 'success'],
	additionalProperties: false,
});

const userSessionsByHourResponseSchema = ajv.compile<{
	week: { hour: number; day: number; month: number; year: number; users: number }[];
}>({
	type: 'object',
	properties: {
		week: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					hour: { type: 'number' },
					day: { type: 'number' },
					month: { type: 'number' },
					year: { type: 'number' },
					users: { type: 'number' },
				},
				required: ['hour', 'day', 'month', 'year', 'users'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['week', 'success'],
	additionalProperties: false,
});

declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'/v1/engagement-dashboard/users/active-users': {
			GET: (params: { start: string; end: string }) => {
				month: {
					day: number;
					month: number;
					year: number;
					usersList: IUser['_id'][];
					users: number;
				}[];
			};
		};
		'/v1/engagement-dashboard/users/chat-busier/weekly-data': {
			GET: (params: { start: string }) => {
				month: {
					users: number;
					day: number;
					month: number;
					year: number;
				}[];
			};
		};
		'/v1/engagement-dashboard/users/chat-busier/hourly-data': {
			GET: (params: { start: string }) => {
				hours: {
					users: number;
					hour: number;
				}[];
			};
		};
		'/v1/engagement-dashboard/users/users-by-time-of-the-day-in-a-week': {
			GET: (params: { start: string; end: string }) => {
				week: {
					users: number;
					hour: number;
					day: number;
					month: number;
					year: number;
				}[];
			};
		};
		'/v1/engagement-dashboard/users/new-users': {
			GET: (params: { start: string; end: string }) => {
				days: { day: Date; users: number }[];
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
	'engagement-dashboard/users/new-users',
	{
		summary: 'Get New Users',
		tags: ['Users Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve the metrics of newly registered users during a specific period.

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
									day: '2023-02-09T00:00:00.000Z',
									users: 1,
								},
								{
									day: '2023-02-06T00:00:00.000Z',
									users: 6,
								},
								{
									day: '2023-02-01T00:00:00.000Z',
									users: 1,
								},
								{
									day: '2023-01-24T00:00:00.000Z',
									users: 1,
								},
								{
									day: '2023-01-17T00:00:00.000Z',
									users: 1,
								},
							],
							period: {
								count: 27,
								variation: 27,
							},
							yesterday: {
								count: 0,
								variation: 0,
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
			200: newUsersResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start, end } = this.queryParams;

		const data = await findWeeklyUsersRegisteredData(transformDatesForAPI(start, end));
		return API.v1.success(data);
	},
);

API.v1.get(
	'engagement-dashboard/users/active-users',
	{
		summary: 'Get Active Users',
		tags: ['Users Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve the metrics of active users in the workspace during a specific period.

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
							month: [
								{
									usersList: ['rYhzFRd2QZjNwAAXX'],
									users: 1,
									day: 5,
									month: 5,
									year: 2023,
								},
								{
									usersList: ['rYhzFRd2QZjNwAAXX'],
									users: 1,
									day: 4,
									month: 5,
									year: 2023,
								},
								{
									usersList: ['rYhzFRd2QZjNwAAXX'],
									users: 1,
									day: 3,
									month: 5,
									year: 2023,
								},
								{
									usersList: ['rYhzFRd2QZjNwAAXX'],
									users: 1,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									usersList: ['rbAXPnMktTFbNpwtJ', '9iN96PXnDK7XAYESA'],
									users: 2,
									day: 17,
									month: 4,
									year: 2023,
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
			200: activeUsersResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start, end } = this.queryParams;

		const data = await findActiveUsersMonthlyData(transformDatesForAPI(start, end));
		return API.v1.success(data);
	},
);

API.v1.get(
	'engagement-dashboard/users/chat-busier/hourly-data',
	{
		summary: 'Get Hourly Data When Chat is Busier',
		tags: ['Users Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve hourly data when chat is busier.

Permission required: \`view-engagement-dashboard\` 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.1.0            | Unknown query parameters return \`400\`. Validation error messages changed. |
|3.1.0            | Added       |`,
		examples: {
			query: {
				start: '2023-10-29T14:48:00.000Z',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							hours: [
								{
									users: 3,
									hour: 22,
								},
								{
									users: 3,
									hour: 20,
								},
								{
									users: 4,
									hour: 18,
								},
								{
									users: 2,
									hour: 16,
								},
								{
									users: 4,
									hour: 14,
								},
								{
									users: 4,
									hour: 12,
								},
								{
									users: 2,
									hour: 10,
								},
								{
									users: 1,
									hour: 8,
								},
								{
									users: 1,
									hour: 6,
								},
								{
									users: 1,
									hour: 4,
								},
								{
									users: 0,
									hour: 2,
								},
								{
									users: 0,
									hour: 0,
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
		},
		authRequired: true,
		permissionsRequired: ['view-engagement-dashboard'],
		license: ['engagement-dashboard'],
		query: isStartDateParams,
		response: {
			200: hourlyDataResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start } = this.queryParams;

		const data = await findBusiestsChatsInADayByHours(transformDatesForAPI(start));
		return API.v1.success(data);
	},
);

API.v1.get(
	'engagement-dashboard/users/chat-busier/weekly-data',
	{
		summary: 'Get Weekly Data When Chat is Busier',
		tags: ['Users Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieves weekly data when chat is busier. 

Permission required: \`view-engagement-dashboard\` 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.1.0            | Unknown query parameters return \`400\`. Validation error messages changed. |
|3.1.0            | Added       |`,
		examples: {
			query: {
				start: '2023-10-29T14:48:00.000Z',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							days: [
								{
									day: '2023-02-01T00:00:00.000Z',
									users: 1,
								},
								{
									day: '2023-01-24T00:00:00.000Z',
									users: 1,
								},
								{
									day: '2023-01-17T00:00:00.000Z',
									users: 1,
								},
							],
							period: {
								count: 27,
								variation: 27,
							},
							yesterday: {
								count: 0,
								variation: 0,
							},
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			start: 'The start date as an ISO 8601 date-time string, for example `2023-10-29T14:48:00.000Z`. Required.',
		},
		authRequired: true,
		permissionsRequired: ['view-engagement-dashboard'],
		license: ['engagement-dashboard'],
		query: isStartDateParams,
		response: {
			200: weeklyChatBusierResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start } = this.queryParams;

		const data = await findBusiestsChatsWithinAWeek(transformDatesForAPI(start));
		return API.v1.success(data);
	},
);

API.v1.get(
	'engagement-dashboard/users/users-by-time-of-the-day-in-a-week',
	{
		summary: 'Get User By Time of the Day',
		tags: ['Users Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve users by hours at a particular time of the day in a week.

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
							week: [
								{
									users: 1,
									hour: 23,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 22,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 21,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 20,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 19,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 18,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 17,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 16,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 15,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 14,
									day: 2,
									month: 5,
									year: 2023,
								},
								{
									users: 1,
									hour: 1,
									day: 1,
									month: 5,
									year: 2023,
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
			200: userSessionsByHourResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start, end } = this.queryParams;

		const data = await findUserSessionsByHourWithinAWeek(transformDatesForAPI(start, end));
		return API.v1.success(data);
	},
);
