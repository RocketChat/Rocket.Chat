import type { ILivechatBusinessHour } from '@rocket.chat/core-typings';
import {
	ajv,
	ajvQuery,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { findBusinessHours } from '../../../lib/omnichannel/business-hour/lib/business-hour';

const isLivechatBusinessHoursQuery = ajvQuery.compile<PaginatedRequest<{ name?: string }>>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true },
		name: { type: 'string', nullable: true },
	},
	additionalProperties: false,
});

const livechatBusinessHoursEndpoints = API.v1.get(
	'livechat/business-hours',
	{
		summary: 'Get Business Hours',
		tags: ['Omnichannel Business Hours'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Retrieves all the <a href='https://docs.rocket.chat/docs/business-hours' target='_blank'>business hours</a> attached to a workspace.
Permission required: \`view-livechat-business-hours\``,
		examples: {
			query: {
				offset: 50,
				count: 25,
			},
			response: {
				200: {
					'Example 1': {
						value: {
							businessHours: [
								{
									_id: '5eeed2c5ffea9759d3a0e5ac',
									name: '',
									active: true,
									type: 'default',
									ts: '2020-06-21T03:24:02.252Z',
									workHours: [
										{
											day: 'Monday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Monday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Monday',
													time: '08:00',
												},
											},
											finish: {
												time: '21:06',
												utc: {
													dayOfWeek: 'Monday',
													time: '21:06',
												},
												cron: {
													dayOfWeek: 'Monday',
													time: '21:06',
												},
											},
											open: true,
										},
										{
											day: 'Tuesday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Tuesday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Tuesday',
													time: '08:00',
												},
											},
											finish: {
												time: '10:00',
												utc: {
													dayOfWeek: 'Tuesday',
													time: '10:00',
												},
												cron: {
													dayOfWeek: 'Tuesday',
													time: '10:00',
												},
											},
											open: true,
										},
										{
											day: 'Wednesday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Wednesday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Wednesday',
													time: '08:00',
												},
											},
											finish: {
												time: '21:00',
												utc: {
													dayOfWeek: 'Wednesday',
													time: '21:00',
												},
												cron: {
													dayOfWeek: 'Wednesday',
													time: '21:00',
												},
											},
											open: true,
										},
										{
											day: 'Thursday',
											start: {
												time: '01:00',
												utc: {
													dayOfWeek: 'Thursday',
													time: '01:00',
												},
												cron: {
													dayOfWeek: 'Thursday',
													time: '01:00',
												},
											},
											finish: {
												time: '23:00',
												utc: {
													dayOfWeek: 'Thursday',
													time: '23:00',
												},
												cron: {
													dayOfWeek: 'Thursday',
													time: '23:00',
												},
											},
											open: true,
										},
										{
											day: 'Friday',
											start: {
												time: '10:00',
												utc: {
													dayOfWeek: 'Friday',
													time: '10:00',
												},
												cron: {
													dayOfWeek: 'Friday',
													time: '10:00',
												},
											},
											finish: {
												time: '22:00',
												utc: {
													dayOfWeek: 'Friday',
													time: '22:00',
												},
												cron: {
													dayOfWeek: 'Friday',
													time: '22:00',
												},
											},
											open: true,
										},
										{
											day: 'Saturday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Saturday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Saturday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Saturday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Saturday',
													time: '20:00',
												},
											},
											open: false,
										},
										{
											day: 'Sunday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Sunday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Sunday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Sunday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Sunday',
													time: '20:00',
												},
											},
											open: false,
										},
									],
									timezone: {
										name: 'Africa/Abidjan',
										utc: '0',
									},
									_updatedAt: '2022-12-05T17:12:11.585Z',
									departmentsToApplyBusinessHour: '',
								},
								{
									_id: '62b1f74aa98c5b539adc912c',
									ts: '2022-06-21T16:52:26.386Z',
									name: 'indian support time',
									workHours: [
										{
											day: 'Monday',
											start: {
												time: '10:00',
												utc: {
													dayOfWeek: 'Monday',
													time: '04:30',
												},
												cron: {
													dayOfWeek: 'Monday',
													time: '04:30',
												},
											},
											finish: {
												time: '12:00',
												utc: {
													dayOfWeek: 'Monday',
													time: '06:30',
												},
												cron: {
													dayOfWeek: 'Monday',
													time: '06:30',
												},
											},
											open: true,
										},
										{
											day: 'Tuesday',
											start: {
												time: '00:00',
												utc: {
													dayOfWeek: 'Monday',
													time: '18:30',
												},
												cron: {
													dayOfWeek: 'Monday',
													time: '18:30',
												},
											},
											finish: {
												time: '23:00',
												utc: {
													dayOfWeek: 'Tuesday',
													time: '17:30',
												},
												cron: {
													dayOfWeek: 'Tuesday',
													time: '17:30',
												},
											},
											open: true,
										},
										{
											day: 'Wednesday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Wednesday',
													time: '02:30',
												},
												cron: {
													dayOfWeek: 'Wednesday',
													time: '02:30',
												},
											},
											finish: {
												time: '23:00',
												utc: {
													dayOfWeek: 'Wednesday',
													time: '17:30',
												},
												cron: {
													dayOfWeek: 'Wednesday',
													time: '17:30',
												},
											},
											open: true,
										},
										{
											day: 'Thursday',
											start: {
												time: '10:00',
												utc: {
													dayOfWeek: 'Thursday',
													time: '04:30',
												},
												cron: {
													dayOfWeek: 'Thursday',
													time: '04:30',
												},
											},
											finish: {
												time: '01:00',
												utc: {
													dayOfWeek: 'Wednesday',
													time: '19:30',
												},
												cron: {
													dayOfWeek: 'Wednesday',
													time: '19:30',
												},
											},
											open: true,
										},
										{
											day: 'Friday',
											start: {
												time: '12:00',
												utc: {
													dayOfWeek: 'Friday',
													time: '06:30',
												},
												cron: {
													dayOfWeek: 'Friday',
													time: '06:30',
												},
											},
											finish: {
												time: '23:50',
												utc: {
													dayOfWeek: 'Friday',
													time: '18:20',
												},
												cron: {
													dayOfWeek: 'Friday',
													time: '18:20',
												},
											},
											open: true,
										},
										{
											day: 'Saturday',
											start: {
												time: '00:00',
												utc: {
													dayOfWeek: 'Friday',
													time: '18:30',
												},
												cron: {
													dayOfWeek: 'Friday',
													time: '18:30',
												},
											},
											finish: {
												time: '00:00',
												utc: {
													dayOfWeek: 'Friday',
													time: '18:30',
												},
												cron: {
													dayOfWeek: 'Friday',
													time: '18:30',
												},
											},
											open: false,
										},
										{
											day: 'Sunday',
											start: {
												time: '00:00',
												utc: {
													dayOfWeek: 'Saturday',
													time: '18:30',
												},
												cron: {
													dayOfWeek: 'Saturday',
													time: '18:30',
												},
											},
											finish: {
												time: '00:00',
												utc: {
													dayOfWeek: 'Saturday',
													time: '18:30',
												},
												cron: {
													dayOfWeek: 'Saturday',
													time: '18:30',
												},
											},
											open: false,
										},
									],
									active: true,
									type: 'custom',
									timezone: {
										name: 'Asia/Kolkata',
										utc: '+05:30',
									},
									_updatedAt: '2022-11-28T10:41:17.303Z',
								},
							],
							count: 2,
							offset: 0,
							total: 2,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			name: 'Name of the business hour.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		permissionsRequired: ['view-livechat-business-hours'],
		license: ['livechat-enterprise'],
		query: isLivechatBusinessHoursQuery,
		response: {
			200: ajv.compile<PaginatedResult<{ businessHours: ILivechatBusinessHour[] }>>({
				type: 'object',
				properties: {
					businessHours: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								_id: { type: 'string' },
								name: { type: 'string' },
								active: { type: 'boolean' },
								type: { type: 'string' },
								departments: {
									type: 'array',
									items: {
										type: 'object',
										properties: { _id: { type: 'string' }, name: { type: 'string' } },
										required: ['_id'],
										additionalProperties: false,
									},
								},
							},
							required: ['_id'],
							additionalProperties: true,
						},
					},
					count: { type: 'number' },
					offset: { type: 'number' },
					total: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['businessHours', 'count', 'offset', 'total', 'success'],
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
		const { name } = this.queryParams;

		return API.v1.success({ ...(await findBusinessHours(this.userId, { offset, count, sort }, name)) });
	},
);

type LivechatBusinessHoursEndpoints = ExtractRoutesFromAPI<typeof livechatBusinessHoursEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatBusinessHoursEndpoints {}
}
