import { Users } from '@rocket.chat/models';
import {
	ajv,
	isLivechatAnalyticsAgentOverviewProps,
	isLivechatAnalyticsOverviewProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { getAgentOverviewDataCached, getAnalyticsOverviewDataCached } from '../../../lib/omnichannel/AnalyticsTyped';
import { settings } from '../../../settings';
import type { ExtractRoutesFromAPI } from '../../ApiClass';

const agentOverviewResponseSchema = ajv.compile<{ head?: { name: string }[]; data?: { name: string; value: string | number }[] }>({
	type: 'object',
	properties: {
		head: {
			type: 'array',
			items: {
				type: 'object',
				properties: { name: { type: 'string' } },
				required: ['name'],
				additionalProperties: false,
			},
		},
		data: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					name: { type: 'string' },
					value: { type: ['string', 'number'] },
				},
				required: ['name', 'value'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

const overviewResponseSchema = ajv.compile<{ title: string; value: string | number }[] | void>({
	anyOf: [
		{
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
		{
			type: 'object',
			properties: { success: { type: 'boolean', enum: [true] } },
			required: ['success'],
			additionalProperties: false,
		},
	],
});

const livechatAnalyticsStatisticsEndpoints = API.v1
	.get(
		'livechat/analytics/agent-overview',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsAgentOverviewProps,
			response: {
				200: agentOverviewResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { name, departmentId, from, to } = this.queryParams;

			if (!name) {
				throw new Error('invalid-chart-name');
			}

			const user = await Users.findOneById(this.userId, { projection: { _id: 1, utcOffset: 1 } });
			const data = await getAgentOverviewDataCached({
				departmentId,
				utcOffset: user?.utcOffset || 0,
				daterange: { from, to },
				chartOptions: { name },
				executedBy: this.userId,
			});

			return API.v1.success(data ?? {});
		},
	)
	.get(
		'livechat/analytics/overview',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isLivechatAnalyticsOverviewProps,
			response: {
				200: overviewResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { name, departmentId, from, to } = this.queryParams;

			if (!name) {
				throw new Error('invalid-chart-name');
			}

			const user = await Users.findOneById(this.userId, { projection: { _id: 1, utcOffset: 1, language: 1 } });
			const language = user?.language || settings.get('Language') || 'en';

			return API.v1.success(
				await getAnalyticsOverviewDataCached({
					departmentId,
					utcOffset: user?.utcOffset || 0,
					daterange: { from, to },
					analyticsOptions: { name },
					language,
					executedBy: this.userId,
				}),
			);
		},
	);

type LivechatAnalyticsStatisticsEndpoints = ExtractRoutesFromAPI<typeof livechatAnalyticsStatisticsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAnalyticsStatisticsEndpoints {}
}
