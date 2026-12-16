import { OmnichannelAnalytics } from '@rocket.chat/core-services';
import { Users } from '@rocket.chat/models';
import {
	ajv,
	isGETDashboardTotalizerParams,
	isGETDashboardsAgentStatusParams,
	isGETLivechatAnalyticsDashboardsChartDataParams,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
	GETLivechatAnalyticsDashboardsChartDataSuccessSchema,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import {
	getProductivityMetricsAsyncCached,
	getConversationsMetricsAsyncCached,
	getAgentsProductivityMetricsAsyncCached,
	getChatsMetricsAsyncCached,
	findAllChatsStatusAsyncCached,
	findAllChatMetricsByAgentAsyncCached,
	findAllAgentsStatusAsyncCached,
	findAllChatMetricsByDepartmentAsyncCached,
	findAllResponseTimeMetricsAsyncCached,
} from '../../../lib/omnichannel/analytics/dashboards';
import type { ExtractRoutesFromAPI } from '../../ApiClass';

const totalizersResponseSchema = ajv.compile<{ totalizers: { title: string; value: string | number }[] }>({
	type: 'object',
	properties: {
		totalizers: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					title: { type: 'string' },
					value: { type: ['string', 'number'] },
				},
				required: ['title', 'value'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['totalizers', 'success'],
	additionalProperties: false,
});

const chatsStatusResponseSchema = ajv.compile<{ open: number; closed: number; queued: number; onhold: number }>({
	type: 'object',
	properties: {
		open: { type: 'number' },
		closed: { type: 'number' },
		queued: { type: 'number' },
		onhold: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['open', 'closed', 'queued', 'onhold', 'success'],
	additionalProperties: false,
});

const chatsPerAgentResponseSchema = ajv.compile<Record<string, { open: number; closed: number; onhold: number }>>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	additionalProperties: {
		type: 'object',
		properties: {
			open: { type: 'number' },
			closed: { type: 'number' },
			onhold: { type: 'number' },
		},
		required: ['open', 'closed', 'onhold'],
		additionalProperties: false,
	},
	required: ['success'],
});

const chatsPerDepartmentResponseSchema = ajv.compile<Record<string, { open: number; closed: number }>>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	additionalProperties: {
		type: 'object',
		properties: {
			open: { type: 'number' },
			closed: { type: 'number' },
		},
		required: ['open', 'closed'],
		additionalProperties: false,
	},
	required: ['success'],
});

const timingSchema = {
	type: 'object',
	properties: {
		avg: { type: 'number' },
		longest: { type: 'number', nullable: true },
	},
	required: ['avg', 'longest'],
	additionalProperties: false,
} as const;

const timingsResponseSchema = ajv.compile<{
	response: { avg: number; longest: number | null };
	reaction: { avg: number; longest: number | null };
	chatDuration: { avg: number; longest: number | null };
}>({
	type: 'object',
	properties: {
		response: timingSchema,
		reaction: timingSchema,
		chatDuration: timingSchema,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['response', 'reaction', 'chatDuration', 'success'],
	additionalProperties: false,
});

const agentsStatusResponseSchema = ajv.compile<{ offline: number; away: number; busy: number; available: number }>({
	type: 'object',
	properties: {
		_id: { type: 'string', nullable: true },
		offline: { type: 'number' },
		away: { type: 'number' },
		busy: { type: 'number' },
		available: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

const livechatAnalyticsEndpoints = API.v1
	.get(
		'livechat/analytics/dashboards/conversation-totalizers',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardTotalizerParams,
			response: {
				200: totalizersResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}

			const user = await Users.findOneById(this.userId, { projection: { utcOffset: 1, language: 1 } });
			if (!user) {
				return API.v1.failure('User not found');
			}

			const totalizers = await getConversationsMetricsAsyncCached({ start, end, departmentId, user });
			return API.v1.success(totalizers);
		},
	)
	.get(
		'livechat/analytics/dashboards/agents-productivity-totalizers',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardTotalizerParams,
			response: {
				200: totalizersResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}

			const user = await Users.findOneById(this.userId, { projection: { utcOffset: 1, language: 1 } });
			if (!user) {
				return API.v1.failure('User not found');
			}

			const totalizers = await getAgentsProductivityMetricsAsyncCached({ start, end, departmentId, user });
			return API.v1.success(totalizers);
		},
	)
	.get(
		'livechat/analytics/dashboards/chats-totalizers',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardTotalizerParams,
			response: {
				200: totalizersResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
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

			const totalizers = await getChatsMetricsAsyncCached({ start: startDate, end: endDate, departmentId });
			return API.v1.success(totalizers);
		},
	)
	.get(
		'livechat/analytics/dashboards/productivity-totalizers',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardTotalizerParams,
			response: {
				200: totalizersResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { start, end } = this.queryParams;
			const { departmentId } = this.queryParams;

			if (isNaN(Date.parse(start))) {
				return API.v1.failure('The "start" query parameter must be a valid date.');
			}

			if (isNaN(Date.parse(end))) {
				return API.v1.failure('The "end" query parameter must be a valid date.');
			}

			const user = await Users.findOneById(this.userId, { projection: { utcOffset: 1, language: 1 } });
			if (!user) {
				return API.v1.failure('User not found');
			}

			const totalizers = await getProductivityMetricsAsyncCached({ start, end, departmentId, user });

			return API.v1.success(totalizers);
		},
	)
	.get(
		'livechat/analytics/dashboards/charts/chats',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardTotalizerParams,
			response: {
				200: chatsStatusResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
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

			const result = await findAllChatsStatusAsyncCached({ start: startDate, end: endDate, departmentId });

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/charts/chats-per-agent',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardTotalizerParams,
			response: {
				200: chatsPerAgentResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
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
			const result = await findAllChatMetricsByAgentAsyncCached({ start: startDate, end: endDate, departmentId });

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/charts/agents-status',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardsAgentStatusParams,
			response: {
				200: agentsStatusResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { departmentId } = this.queryParams;

			const result = await findAllAgentsStatusAsyncCached({ departmentId });

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/charts/chats-per-department',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardTotalizerParams,
			response: {
				200: chatsPerDepartmentResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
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

			const result = (await findAllChatMetricsByDepartmentAsyncCached({ start: startDate, end: endDate, departmentId })) as {
				[k: string]: { open: number; closed: number };
			};

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/charts/timings',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETDashboardTotalizerParams,
			response: {
				200: timingsResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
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

			const result = await findAllResponseTimeMetricsAsyncCached({ start: startDate, end: endDate, departmentId });

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/charts-data',
		{
			response: {
				200: GETLivechatAnalyticsDashboardsChartDataSuccessSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETLivechatAnalyticsDashboardsChartDataParams,
		},
		async function action() {
			const { chartName, start, end, departmentId } = this.queryParams;

			const chartData = await OmnichannelAnalytics.getAnalyticsChartData({
				daterange: {
					from: start,
					to: end,
				},
				chartOptions: {
					name: chartName,
				},
				utcOffset: this.user.utcOffset,
				executedBy: this.user._id,
				departmentId,
			});

			if (!chartData) {
				return API.v1.success({
					chartLabel: chartName,
					dataLabels: [],
					dataPoints: [],
				});
			}

			return API.v1.success(chartData);
		},
	);

type LivechatAnalyticsEndpoints = ExtractRoutesFromAPI<typeof livechatAnalyticsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAnalyticsEndpoints {}
}
