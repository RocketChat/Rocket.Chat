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
			summary: 'Get Agent Analytics Overview',
			tags: ['Omnichannel Statistics'],
			description: `Get the analytics overview for the agents in your workspace.
Permission required: \`view-livechat-manager\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.4.0             | Added       |`,
			examples: {
				query: {
					from: '2019-05-22T12:11:45.392Z',
					to: '2023-05-22T12:11:45.392Z',
					departmentId: 'The department ID to return results for.',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								head: [
									{
										name: 'Agent',
									},
									{
										name: 'Total_messages',
									},
								],
								data: [
									{
										name: 'kim',
										value: '25',
									},
									{
										name: 'jane',
										value: '50',
									},
									{
										name: 'baek',
										value: '44',
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'name' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'from' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: "must have required property 'to' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				name: `The data that you want to get. The available options are:
* \`Total_conversations\`
* \`Avg_chat_duration\`
* \`Total_messages\`
* \`Avg_first_response_time\`
* \`Best_first_response_time\`
* \`Avg_response_time\`
* \`Avg_reaction_time\``,
				from: 'The start date',
				to: 'The end date',
				departmentId: 'The department ID to return results for.',
			},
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
			summary: 'Get Analytics Overview',
			tags: ['Omnichannel Statistics'],
			description: `Get the overview of omnichannel analytics in your workspace.
Permission required: \`view-livechat-manager\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.4.0             | Added       |`,
			examples: {
				query: {
					name: 'Conversations',
					from: '2019-05-22T12:11:45.392Z',
					to: '2023-05-22T12:11:45.392Z',
					departmentId: 'jsi9w0oakusss',
				},
				response: {
					200: {
						'Success Example': {
							value: [
								{
									title: 'Total_conversations',
									value: 1086,
								},
								{
									title: 'Open_conversations',
									value: 119,
								},
								{
									title: 'On_Hold_conversations',
									value: 1,
								},
								{
									title: 'Total_messages',
									value: 4892,
								},
								{
									title: 'Busiest_day',
									value: 'Tuesday',
								},
								{
									title: 'Conversations_per_day',
									value: '0.74',
								},
								{
									title: 'Busiest_time',
									value: '7AM- 8AM',
								},
							],
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'name' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'from' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: "must have required property 'to' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				name: 'The data that you want to get. The available options are: `Productivity`, `Conversations`',
				from: 'The start date',
				to: 'The end date',
				departmentId: 'The department ID to return results for.',
			},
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
