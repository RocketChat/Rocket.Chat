import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	isLivechatAnalyticsDepartmentsAmountOfChatsProps,
	isLivechatAnalyticsDepartmentsAverageServiceTimeProps,
	isLivechatAnalyticsDepartmentsAverageChatDurationTimeProps,
	isLivechatAnalyticsDepartmentsTotalServiceTimeProps,
	isLivechatAnalyticsDepartmentsAverageWaitingTimeProps,
	isLivechatAnalyticsDepartmentsTotalTransferredChatsProps,
	isLivechatAnalyticsDepartmentsTotalAbandonedChatsProps,
	isLivechatAnalyticsDepartmentsPercentageAbandonedChatsProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import {
	findAllRoomsAsync,
	findAllAverageServiceTimeAsync,
	findAllServiceTimeAsync,
	findAllAverageWaitingTimeAsync,
	findAllNumberOfTransferredRoomsAsync,
	findAllNumberOfAbandonedRoomsAsync,
	findPercentageOfAbandonedRoomsAsync,
	findAllAverageOfChatDurationTimeAsync,
} from '../../../../../server/lib/omnichannel/analytics/departments';

const departmentsAnalyticsResponse = <TMetric extends string>(...metrics: TMetric[]) =>
	ajv.compile<PaginatedResult<{ departments: ({ _id: string | null } & Record<TMetric, number>)[] }>>({
		type: 'object',
		properties: {
			departments: {
				type: 'array',
				items: {
					type: 'object',
					properties: {
						_id: { type: 'string', nullable: true },
						...Object.fromEntries(metrics.map((metric) => [metric, { type: 'number' }])),
					},
					required: ['_id', ...metrics],
					additionalProperties: false,
				},
			},
			count: { type: 'number' },
			offset: { type: 'number' },
			total: { type: 'number' },
			success: { type: 'boolean', enum: [true] },
		},
		required: ['departments', 'count', 'offset', 'total', 'success'],
		additionalProperties: false,
	});

const livechatAnalyticsDepartmentsEndpoints = API.v1
	.get(
		'livechat/analytics/departments/amount-of-chats',
		{
			summary: 'Get Number of Chats',
			tags: ['Omnichannel Departments'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Gives the number of chat rooms by department. Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					offset: 50,
					count: 25,
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					departmentId: '64181a0728384134ed600dcc',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										rooms: 13,
										_id: 'NJaMpSvZFZ4NAXm3j',
									},
									{
										rooms: 10,
										_id: '8MGLTfaKLCbE9CqR8',
									},
									{
										rooms: 4,
										_id: 'MpAiP9PMyHwBcmALx',
									},
									{
										rooms: 51,
										_id: 'Yi87Ju7eTHiZQ7CJt',
									},
								],
								count: 4,
								offset: 0,
								total: 11,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'Accepted for compatibility; not used by this endpoint.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				start: 'The start date.',
				end: 'The end date.',
				answered: 'Whether the chats are answered or not.',
				departmentId: 'Enter the department ID for which you want the number of chats.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsDepartmentsAmountOfChatsProps,
			license: ['livechat-enterprise'],
			response: {
				200: departmentsAnalyticsResponse('rooms'),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { answered, departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { departments, total } = await findAllRoomsAsync({
				start: startDate,
				end: endDate,
				answered: answered === 'true',
				departmentId,
				options: { offset, count },
			});
			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/departments/average-service-time',
		{
			summary: 'Get Average Service Time',
			tags: ['Omnichannel Departments'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Returns average service time (in seconds) for chats by department. Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					offset: 50,
					count: 25,
					departmentId: 'CAJioQNAvLnYWTy8i',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										_id: 'sLYp3ry7CRizaP3rJ',
										averageServiceTimeInSeconds: 2941,
									},
									{
										_id: 'BiqbQav59HD2LzXEY',
										averageServiceTimeInSeconds: 5831,
									},
									{
										_id: '8MGLTfaKLCbE9CqR8',
										averageServiceTimeInSeconds: 1635,
									},
								],
								count: 8,
								offset: 0,
								total: 8,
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
				departmentId: 'Enter the department ID for which you want the average service time.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsDepartmentsAverageServiceTimeProps,
			license: ['livechat-enterprise'],
			response: {
				200: departmentsAnalyticsResponse('averageServiceTimeInSeconds'),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { departments, total } = await findAllAverageServiceTimeAsync({
				start: startDate,
				end: endDate,
				departmentId,
				options: { offset, count },
			});
			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/departments/average-chat-duration-time',
		{
			summary: 'Get Average Chat Duration',
			tags: ['Omnichannel Departments'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Returns the average chat duration of each department. Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					offset: 50,
					count: 25,
					departmentId: '64cf6c6feb07a913d946f34d',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										_id: '64cf6c6feb07a913d946f34d',
										averageChatDurationTimeInSeconds: 3314449,
									},
									{
										_id: '64181a0728384134ed600dcc',
										averageChatDurationTimeInSeconds: 174296,
									},
								],
								count: 2,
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
				departmentId: 'Enter the department ID for which you want the average chat duration.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsDepartmentsAverageChatDurationTimeProps,
			license: ['livechat-enterprise'],
			response: {
				200: departmentsAnalyticsResponse('averageChatDurationTimeInSeconds'),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { departments, total } = await findAllAverageOfChatDurationTimeAsync({
				start: startDate,
				end: endDate,
				departmentId,
				options: { offset, count },
			});
			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/departments/total-service-time',
		{
			summary: 'Get Total Service Time',
			tags: ['Omnichannel Departments'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Gives the total service time (in seconds) by department. Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					offset: 50,
					count: 25,
					departmentId: '64cf6c6feb07a913d946f34d',
				},
				response: {
					206: {
						'Success Example': {
							value: {
								departments: [
									{
										_id: '64181a0728384134ed600dcc',
										chats: 5,
										serviceTimeDuration: 268684,
									},
									{
										_id: '64cf6c6feb07a913d946f34d',
										chats: 1,
										serviceTimeDuration: 2461,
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
				sort: 'Accepted for compatibility; not used by this endpoint.',
				start: 'The start date.',
				end: 'The end date.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				departmentId: 'Enter the department ID for which you want the total service time.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsDepartmentsTotalServiceTimeProps,
			license: ['livechat-enterprise'],
			response: {
				200: departmentsAnalyticsResponse('chats', 'serviceTimeDuration'),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { departments, total } = await findAllServiceTimeAsync({
				start: startDate,
				end: endDate,
				departmentId,
				options: { offset, count },
			});
			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/departments/average-waiting-time',
		{
			summary: 'Get Average Waiting Time',
			tags: ['Omnichannel Departments'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Gives the average visitor waiting time (in seconds) by department. Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					offset: 50,
					count: 25,
					departmentId: '64181a0728384134ed600dcc',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										_id: '64181a0728384134ed600dcc',
										averageWaitingTimeInSeconds: 199,
									},
									{
										_id: '649230d479f5c6e276cf4a12',
										averageWaitingTimeInSeconds: 521,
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
				sort: 'Accepted for compatibility; not used by this endpoint.',
				start: 'The start date.',
				end: 'The end date.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				departmentId: 'Enter the department ID for which you want the average waiting time.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsDepartmentsAverageWaitingTimeProps,
			license: ['livechat-enterprise'],
			response: {
				200: departmentsAnalyticsResponse('averageWaitingTimeInSeconds'),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { departments, total } = await findAllAverageWaitingTimeAsync({
				start: startDate,
				end: endDate,
				departmentId,
				options: { offset, count },
			});
			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/departments/total-transferred-chats',
		{
			summary: 'Get Total Transferred Chats',
			tags: ['Omnichannel Departments'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Gives the total number of transferred chats by department. Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					offset: 50,
					count: 25,
					departmentId: 'GgYvrkAF63aeQmsh4',
				},
				response: {
					206: {
						'Success Example': {
							value: {
								departments: [
									{
										numberOfTransferredRooms: 6,
										_id: 'BiqbQav59HD2LzXEY',
									},
									{
										numberOfTransferredRooms: 27,
										_id: 'CAJioQNAvLnYWTy8i',
									},
									{
										numberOfTransferredRooms: 1,
										_id: '8MGLTfaKLCbE9CqR8',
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
				departmentId: 'Enter the department ID for which you want the total transferred chats.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsDepartmentsTotalTransferredChatsProps,
			license: ['livechat-enterprise'],
			response: {
				200: departmentsAnalyticsResponse('numberOfTransferredRooms'),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { departments, total } = await findAllNumberOfTransferredRoomsAsync({
				start: startDate,
				end: endDate,
				departmentId,
				options: { offset, count },
			});
			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/departments/total-abandoned-chats',
		{
			summary: 'Get Total Abandoned Chats',
			tags: ['Omnichannel Departments'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Gives the total number of abandoned chats (rooms) by department. Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					offset: 50,
					count: 25,
					departmentId: '4LCeYmCHHnQ3EDBgf',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										abandonedRooms: 3,
										_id: '4LCeYmCHHnQ3EDBgf',
									},
									{
										abandonedRooms: 1,
										_id: '8MGLTfaKLCbE9CqR8',
									},
									{
										abandonedRooms: 1,
										_id: 'Yi87Ju7eTHiZQ7CJt',
									},
									{
										abandonedRooms: 77,
										_id: 'GgYvrkAF63aeQmsh4',
									},
									{
										abandonedRooms: 12,
										_id: 'sLYp3ry7CRizaP3rJ',
									},
									{
										abandonedRooms: 12,
										_id: 'BiqbQav59HD2LzXEY',
									},
									{
										abandonedRooms: 6,
										_id: 'CAJioQNAvLnYWTy8i',
									},
								],
								count: 7,
								offset: 0,
								total: 7,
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
				departmentId: 'Enter the department ID for which you want the total abandoned chats.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsDepartmentsTotalAbandonedChatsProps,
			license: ['livechat-enterprise'],
			response: {
				200: departmentsAnalyticsResponse('abandonedRooms'),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { departments, total } = await findAllNumberOfAbandonedRoomsAsync({
				start: startDate,
				end: endDate,
				departmentId,
				options: { offset, count },
			});
			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/analytics/departments/percentage-abandoned-chats',
		{
			summary: 'Get Percentage of Abandoned Chats',
			tags: ['Omnichannel Departments'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Gives the percentage of abandoned chats per department. Permission required: \`view-livechat-manager\``,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
					offset: 50,
					count: 25,
					departmentId: '64cf6c6feb07a913d946f34d',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										_id: '64cf6c6feb07a913d946f34d',
										percentageOfAbandonedChats: 0,
									},
									{
										_id: '649230d479f5c6e276cf4a12',
										percentageOfAbandonedChats: 0,
									},
									{
										_id: '64181a0728384134ed600dcc',
										percentageOfAbandonedChats: 11,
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
				departmentId: 'Enter the department ID for which you want the percentage of abandoned chats.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsDepartmentsPercentageAbandonedChatsProps,
			license: ['livechat-enterprise'],
			response: {
				200: departmentsAnalyticsResponse('percentageOfAbandonedChats'),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}
			const startDate = new Date(start);

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}
			const endDate = new Date(end);

			const { departments, total } = await findPercentageOfAbandonedRoomsAsync({
				start: startDate,
				end: endDate,
				departmentId,
				options: { offset, count },
			});
			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	);

type LivechatAnalyticsDepartmentsEndpoints = ExtractRoutesFromAPI<typeof livechatAnalyticsDepartmentsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAnalyticsDepartmentsEndpoints {}
}
