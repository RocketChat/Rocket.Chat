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

import {
	findAllConversationsBySourceCached,
	findAllConversationsByStatusCached,
	findAllConversationsByDepartmentCached,
	findAllConversationsByTagsCached,
	findAllConversationsByAgentsCached,
} from './lib/dashboards';
import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { restrictQuery } from '../../../lib/omnichannel/restrictQuery';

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
