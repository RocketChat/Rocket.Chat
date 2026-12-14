import { isClientSafeError } from '@rocket.chat/core-services';
import type { ILivechatMonitor } from '@rocket.chat/core-typings';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	isPOSTLivechatMonitorCreateRequest,
	isPOSTLivechatMonitorsDeleteRequest,
	POSTLivechatMonitorsCreateSuccessResponse,
	POSTLivechatMonitorsDeleteSuccessResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { LivechatEnterprise } from '../../../lib/omnichannel/LivechatEnterprise';
import { findMonitors, findMonitorByUsername } from './lib/monitors';

// The route never validated its query; the schema only types it.
const isLivechatMonitorsListQuery = ajvQuery.compile<PaginatedRequest<{ text?: string }>>({ type: 'object', additionalProperties: true });

const monitorSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		username: { type: 'string' },
		name: { type: 'string' },
		status: { type: 'string' },
		statusLivechat: { type: 'string' },
		emails: { type: 'array', items: { type: 'object' } },
		livechat: { type: 'object' },
	},
	required: ['_id', 'username'],
	additionalProperties: false,
};

const livechatMonitorsEndpoints = API.v1
	.get(
		'livechat/monitors',
		{
			authRequired: true,
			permissionsRequired: ['manage-livechat-monitors'],
			license: ['livechat-enterprise'],
			query: isLivechatMonitorsListQuery,
			response: {
				200: ajv.compile<PaginatedResult<{ monitors: ILivechatMonitor[] }>>({
					type: 'object',
					properties: {
						monitors: { type: 'array', items: monitorSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['monitors', 'count', 'offset', 'total', 'success'],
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
			const { text } = this.queryParams;

			return API.v1.success(
				await findMonitors({
					text,
					pagination: {
						offset,
						count,
						sort,
					},
				}),
			);
		},
	)
	.get(
		'livechat/monitors/:username',
		{
			authRequired: true,
			permissionsRequired: ['manage-livechat-monitors'],
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<ILivechatMonitor>({
					...monitorSchema,
					properties: { ...monitorSchema.properties, success: { type: 'boolean', enum: [true] } },
					required: [...monitorSchema.required, 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { username } = this.urlParams;

			return API.v1.success(
				(await findMonitorByUsername({
					username,
				})) as unknown as ILivechatMonitor,
			);
		},
	)
	.post(
		'livechat/monitors.create',
		{
			response: {
				200: POSTLivechatMonitorsCreateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-monitors'],
			license: ['livechat-enterprise'],
			body: isPOSTLivechatMonitorCreateRequest,
		},
		async function action() {
			const { username } = this.bodyParams;

			const result = await LivechatEnterprise.addMonitor(username);

			return API.v1.success(result);
		},
	)
	.post(
		'livechat/monitors.delete',
		{
			response: {
				200: POSTLivechatMonitorsDeleteSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-monitors'],
			license: ['livechat-enterprise'],
			body: isPOSTLivechatMonitorsDeleteRequest,
		},
		async function action() {
			const { username } = this.bodyParams;

			try {
				const result = await LivechatEnterprise.removeMonitor(username);
				if (!result) {
					return API.v1.failure('error-removing-monitor');
				}

				return API.v1.success();
			} catch (error: unknown) {
				if (isClientSafeError(error)) {
					return API.v1.failure(error.reason);
				}

				return API.v1.failure('error-removing-monitor');
			}
		},
	);

type LivechatMonitorsEndpoints = ExtractRoutesFromAPI<typeof livechatMonitorsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatMonitorsEndpoints {}
}
