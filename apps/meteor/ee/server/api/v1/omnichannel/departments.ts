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
