import type { ReportResult, ReportWithUnmatchingElements } from '@rocket.chat/core-typings';
import {
	ajv,
	isGETDashboardConversationsByType,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { Moment } from 'moment';
import moment from 'moment';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { restrictQuery } from '../../../lib/omnichannel/restrictQuery';
import {
	findAllConversationsBySourceCached,
	findAllConversationsByStatusCached,
	findAllConversationsByDepartmentCached,
	findAllConversationsByTagsCached,
	findAllConversationsByAgentsCached,
} from './lib/dashboards';

const checkDates = (start: Moment, end: Moment) => {
	if (!start.isValid()) {
		throw new Error('The "start" query parameter must be a valid date.');
	}
	if (!end.isValid()) {
		throw new Error('The "end" query parameter must be a valid date.');
	}
	// Check dates are no more than 1 year apart using moment
	// 1.01 === "we allow to pass year by some hours/days"
	if (moment(end).startOf('day').diff(moment(start).startOf('day'), 'year', true) > 1.01) {
		throw new Error('The "start" and "end" query parameters must be less than 1 year apart.');
	}

	if (start.isAfter(end)) {
		throw new Error('The "start" query parameter must be before the "end" query parameter.');
	}
};

const reportProperties = {
	total: { type: 'number' },
	data: {
		type: 'array',
		items: {
			type: 'object',
			properties: { label: { type: 'string' }, value: { type: 'number' } },
			required: ['label', 'value'],
			additionalProperties: false,
		},
	},
	success: { type: 'boolean', enum: [true] },
};

const reportResponse = ajv.compile<ReportResult>({
	type: 'object',
	properties: reportProperties,
	required: ['total', 'data', 'success'],
	additionalProperties: false,
});

const reportWithUnmatchingElementsResponse = ajv.compile<ReportWithUnmatchingElements>({
	type: 'object',
	properties: { ...reportProperties, unspecified: { type: 'number' } },
	required: ['total', 'data', 'unspecified', 'success'],
	additionalProperties: false,
});

const livechatAnalyticsDashboardsReportsEndpoints = API.v1
	.get(
		'livechat/analytics/dashboards/conversations-by-source',
		{
			summary: 'Get Conversations By Source',
			tags: ['Reports'],
			description: `
<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Use this endpoint to view the list of sources of Omnichannel conversation during the specified time range. Permission required: \`view-livechat-reports\`'`,
			examples: {
				query: {
					start: '2025-06-01',
					end: '2025-12-01',
				},
				response: {
					200: {
						'Example 1': {
							value: {
								total: 19,
								data: [
									{
										label: 'widget',
										value: 18,
									},
									{
										label: 'twilio',
										value: 1,
									},
								],
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'Accepted for compatibility; not used by this endpoint.',
				start: 'Enter the start date. Format: YYYY-MM-DD',
				end: 'Enter the end date. Format: YYYY-MM-DD',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-reports'],
			query: isGETDashboardConversationsByType,
			license: ['livechat-enterprise'],
			response: {
				200: reportResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { start, end } = this.queryParams;

			const startDate = moment(start);
			const endDate = moment(end);

			checkDates(startDate, endDate);

			const extraQuery = await restrictQuery({ userId: this.userId });
			const result = await findAllConversationsBySourceCached({ start: startDate.toDate(), end: endDate.toDate(), extraQuery });

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/conversations-by-status',
		{
			summary: 'Get Conversations by Status',
			tags: ['Reports'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

View the metrics of omnichannel conversations in your workspace during a selected time range based on their status: **Open**, **Queued**, **On Hold**, or **Closed**.

Permission required: \`view-livechat-reports\`

### Changelog
| Version      | Description |
| -----------  | ------------|
|6.4.0         | Added       |`,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								total: 25,
								data: [
									{
										label: 'Closed',
										value: 24,
									},
									{
										label: 'Open',
										value: 1,
									},
									{
										label: 'Queued',
										value: 0,
									},
									{
										label: 'On_Hold',
										value: 0,
									},
								],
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
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-reports'],
			query: isGETDashboardConversationsByType,
			license: ['livechat-enterprise'],
			response: {
				200: reportResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { start, end } = this.queryParams;

			const startDate = moment(start);
			const endDate = moment(end);

			checkDates(startDate, endDate);
			const extraQuery = await restrictQuery({ userId: this.userId });
			const result = await findAllConversationsByStatusCached({ start: startDate.toDate(), end: endDate.toDate(), extraQuery });

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/conversations-by-department',
		{
			summary: 'Get Conversations by Departments',
			tags: ['Reports'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>


View the metrics of omnichannel conversations in your workspace during a selected time range based on their departments.

Permission required: \`view-livechat-reports\`

### Changelog
| Version      | Description |
| -----------  | ------------|
|6.4.0         | Added       |`,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								total: 18,
								data: [
									{
										label: 'TestQueue',
										value: 1,
									},
									{
										label: 'TestBH',
										value: 1,
									},
									{
										label: 'Missing',
										value: 16,
									},
								],
								unspecified: 43,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				start: 'The start date.',
				end: 'The end date.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-reports'],
			query: isGETDashboardConversationsByType,
			license: ['livechat-enterprise'],
			response: {
				200: reportWithUnmatchingElementsResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { start, end } = this.queryParams;
			const { sort } = await this.parseJsonQuery();

			const startDate = moment(start);
			const endDate = moment(end);

			checkDates(startDate, endDate);
			const extraQuery = await restrictQuery({ userId: this.userId });
			const result = await findAllConversationsByDepartmentCached({ start: startDate.toDate(), end: endDate.toDate(), sort, extraQuery });

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/conversations-by-tags',
		{
			summary: 'Get Conversations by Tags',
			tags: ['Reports'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

View the metrics of omnichannel conversations in your workspace during a selected time range based on their tags.

Permission required: \`view-livechat-reports\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.4.0         | Added       |`,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								total: 5,
								data: [
									{
										label: 'tech',
										value: 1,
									},
									{
										label: 'solved',
										value: 1,
									},
									{
										label: 'self',
										value: 1,
									},
									{
										label: 'testtags',
										value: 2,
									},
								],
								unspecified: 55,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'JSON object of fields to order the grouped results by, with 1 for ascending and -1 for descending.',
				start: 'The start date.',
				end: 'The end date.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-reports'],
			query: isGETDashboardConversationsByType,
			license: ['livechat-enterprise'],
			response: {
				200: reportWithUnmatchingElementsResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { start, end } = this.queryParams;
			const { sort } = await this.parseJsonQuery();

			const startDate = moment(start);
			const endDate = moment(end);

			checkDates(startDate, endDate);
			const extraQuery = await restrictQuery({ userId: this.userId });
			const result = await findAllConversationsByTagsCached({ start: startDate.toDate(), end: endDate.toDate(), sort, extraQuery });

			return API.v1.success(result);
		},
	)
	.get(
		'livechat/analytics/dashboards/conversations-by-agent',
		{
			summary: 'Get Conversation by Agents',
			tags: ['Reports'],
			description: `
<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

View the metrics of omnichannel conversations in your workspace during a selected time range based on the agents in your workspace.

Permission required: \`view-livechat-reports\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.4.0         | Added       |`,
			examples: {
				query: {
					start: '2020-09-10T23:59:22.345Z',
					end: '2020-09-09T00:11:22.345Z',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								total: 51,
								data: [
									{
										label: '9iN96PXnDK7XAYESA',
										value: 4,
									},
									{
										label: 'Dialog Bot',
										value: 1,
									},
									{
										label: 'Jane Kim',
										value: 15,
									},
									{
										label: 'Baek Kim',
										value: 1,
									},
									{
										label: 'agent5',
										value: 5,
									},
									{
										label: 'Rod',
										value: 5,
									},
									{
										label: 'User One',
										value: 6,
									},
									{
										label: 'oDCQTTquRFJWZtFxY',
										value: 1,
									},
									{
										label: 'sDNa65jXv4JaiGKQP',
										value: 1,
									},
									{
										label: 'testC',
										value: 12,
									},
								],
								unspecified: 9,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'JSON object of fields to order the grouped results by, with 1 for ascending and -1 for descending.',
				start: 'The start date.',
				end: 'The end date.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-reports'],
			query: isGETDashboardConversationsByType,
			license: ['livechat-enterprise'],
			response: {
				200: reportWithUnmatchingElementsResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { start, end } = this.queryParams;
			const { sort } = await this.parseJsonQuery();

			const startDate = moment(start);
			const endDate = moment(end);

			checkDates(startDate, endDate);
			const extraQuery = await restrictQuery({ userId: this.userId });
			const result = await findAllConversationsByAgentsCached({ start: startDate.toDate(), end: endDate.toDate(), sort, extraQuery });

			return API.v1.success(result);
		},
	);

type LivechatAnalyticsDashboardsReportsEndpoints = ExtractRoutesFromAPI<typeof livechatAnalyticsDashboardsReportsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAnalyticsDashboardsReportsEndpoints {}
}
