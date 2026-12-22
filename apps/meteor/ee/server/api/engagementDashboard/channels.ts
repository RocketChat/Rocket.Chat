import type { IDirectMessageRoom, IRoom } from '@rocket.chat/core-typings';
import {
	ajv,
	ajvQuery,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../../server/api';
import { getPaginationItems } from '../../../../server/api/lib/getPaginationItems';
import { findChannelsWithNumberOfMessages } from '../../lib/engagementDashboard/channels';
import { isoDateStringSchema, mapDateForAPI } from '../../lib/engagementDashboard/date';

declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'/v1/engagement-dashboard/channels/list': {
			GET: (params: { start: string; end: string; offset?: number; count?: number }) => {
				channels: {
					room: {
						_id: IRoom['_id'];
						name: IRoom['name'];
						ts: IRoom['ts'];
						t: IRoom['t'];
						_updatedAt: IRoom['_updatedAt'];
						usernames?: IDirectMessageRoom['usernames'];
					};
					messages: number;
					lastWeekMessages: number;
					diffFromLastWeek: number;
				}[];
				count: number;
				offset: number;
				total: number;
			};
		};
	}
}

const isChannelsListParams = ajvQuery.compile<{ start: string; end: string; offset?: string; count?: string }>({
	type: 'object',
	properties: {
		start: {
			...isoDateStringSchema,
			description: 'The start date as an ISO 8601 date-time string, for example `2023-10-29T14:48:00.000Z`. Required.',
		},
		end: {
			...isoDateStringSchema,
			description: 'The end date as an ISO 8601 date-time string, for example `2023-11-05T14:48:00.000Z`. Required.',
		},
		offset: {
			type: 'string',
			description:
				'Number of items to "skip" in the query, i.e. requests return `count` items, skipping the first `offset` items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		count: {
			type: 'string',
			description:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
});

const channelsListResponseSchema = ajv.compile<{
	channels: {
		room: {
			_id: IRoom['_id'];
			name: IRoom['name'];
			ts: IRoom['ts'];
			t: IRoom['t'];
			_updatedAt: IRoom['_updatedAt'];
			usernames?: IDirectMessageRoom['usernames'];
		};
		messages: number;
		lastWeekMessages: number;
		diffFromLastWeek: number;
	}[];
	count: number;
	offset: number;
	total: number;
}>({
	type: 'object',
	properties: {
		channels: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					room: {
						type: 'object',
						properties: {
							_id: { type: 'string' },
							name: { type: 'string' },
							ts: { type: 'string', format: 'date-time' },
							t: { type: 'string' },
							_updatedAt: { type: 'string', format: 'date-time' },
							usernames: { type: 'array', items: { type: 'string' } },
						},
						required: ['_id'],
						additionalProperties: false,
					},
					messages: { type: 'number' },
					lastWeekMessages: { type: 'number' },
					diffFromLastWeek: { type: 'number' },
				},
				required: ['room', 'messages', 'lastWeekMessages', 'diffFromLastWeek'],
				additionalProperties: false,
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['channels', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'engagement-dashboard/channels/list',
	{
		summary: 'Get Channels Engagement',
		tags: ['Channels Engagement'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve all active channels and the number of messages in each channel within a specific period.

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
				count: 50,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							channels: [
								{
									room: {
										_id: 'string',
										name: 'string',
										ts: 'string',
										t: 'string',
										_updatedAt: 'string',
									},
									messages: 0,
									lastWeekMessages: 0,
									diffFromLastWeek: 0,
								},
							],
							total: 0,
							offset: 0,
							count: 0,
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['view-engagement-dashboard'],
		license: ['engagement-dashboard'],
		query: isChannelsListParams,
		response: {
			200: channelsListResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start, end } = this.queryParams;
		const { offset, count } = await getPaginationItems(this.queryParams);

		const { channels, total } = await findChannelsWithNumberOfMessages({
			start: mapDateForAPI(start),
			end: mapDateForAPI(end),
			options: { offset, count },
		});

		return API.v1.success({
			channels,
			total,
			offset,
			count: channels.length,
		});
	},
);
