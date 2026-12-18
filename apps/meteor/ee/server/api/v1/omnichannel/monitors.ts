import { isClientSafeError } from '@rocket.chat/core-services';
import type { ILivechatMonitor } from '@rocket.chat/core-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	isLivechatMonitorsListProps,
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
			summary: 'Get List of Monitors',
			tags: ['Omnichannel Monitors'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Retrieves a list of <a href='https://docs.rocket.chat/docs/monitors' target='_blank'>monitors</a>.
Permission required: \`manage-livechat-monitors\``,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								monitors: [
									{
										_id: 'gxcJTYapi5mPxuAme',
										username: 'Bruno',
										emails: [
											{
												address: '',
												verified: false,
											},
										],
										status: 'offline',
										name: 'Bruno',
										statusLivechat: 'not-available',
									},
									{
										_id: 'QDHWqcubZunM8C4NR',
										username: 'gomes',
										emails: [
											{
												address: '',
												verified: true,
											},
										],
										status: 'offline',
										name: 'Gomes',
										statusLivechat: 'not-available',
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
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				text: 'Filter the result with the text.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-monitors'],
			license: ['livechat-enterprise'],
			query: isLivechatMonitorsListProps,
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
			summary: 'Get a Monitor',
			tags: ['Omnichannel Monitors'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Get details of a specific monitor.
Permission required: \`manage-livechat-monitors\``,
			examples: {
				params: {
					username: '1-agent',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								_id: 'RSb7exHJsiKqwRjPF',
								username: '1-agent',
								emails: [
									{
										address: '1-agent@g.c',
										verified: false,
									},
								],
								status: 'offline',
								name: '1-agent',
								statusLivechat: 'not-available',
								livechat: {
									maxNumberSimultaneousChat: '4',
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				username: 'The username of the person monitoring.',
			},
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
			summary: 'Create a Monitor',
			tags: ['Omnichannel Monitors'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Add a user as monitor. Permission required: \`manage-livechat-monitors\``,
			examples: {
				body: {
					'Example 1': {
						value: {
							username: 'cat.kat',
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								_id: 'J6Q87AnWP5aNc9xhx',
								username: 'cat.kat',
								roles: ['user', 'livechat-agent'],
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								errorType: 'error-invalid-params',
								error: "must have required property 'username'",
							},
						},
					},
				},
			},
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
			summary: 'Delete a Monitor',
			tags: ['Omnichannel Monitors'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Delete an Omnichannel monitor. Permission required: \`manage-livechat-monitors\``,
			examples: {
				body: {
					'Example 1': {
						value: {
							username: 'test.user',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								errorType: 'error-invalid-params',
								error: "must have required property 'username'",
							},
						},
					},
				},
			},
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
