import type { IOmnichannelServiceLevelAgreements } from '@rocket.chat/core-typings';
import { OmnichannelServiceLevelAgreements } from '@rocket.chat/models';
import {
	ajv,
	isLivechatPrioritiesProps,
	isCreateOrUpdateLivechatSlaProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { LivechatEnterprise } from '../../../lib/omnichannel/LivechatEnterprise';
import { findSLA } from './lib/sla';

const slaResponseSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		name: { type: 'string' },
		description: { type: 'string', nullable: true },
		dueTimeInMinutes: { type: 'number' },
		_updatedAt: { type: 'string' },
	},
	required: ['_id', 'name', 'dueTimeInMinutes', '_updatedAt'],
	additionalProperties: false,
};

const savedSlaResponseSchema = ajv.compile<{ sla: Omit<IOmnichannelServiceLevelAgreements, '_updatedAt'> }>({
	type: 'object',
	properties: {
		sla: {
			type: 'object',
			properties: {
				_id: { type: 'string' },
				name: { type: 'string' },
				description: { type: 'string', nullable: true },
				dueTimeInMinutes: { type: 'number' },
				_updatedAt: { type: 'string' },
			},
			required: ['_id', 'name', 'dueTimeInMinutes'],
			additionalProperties: false,
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['sla', 'success'],
	additionalProperties: false,
});

const livechatSlaEndpoints = API.v1
	.get(
		'livechat/sla',
		{
			summary: 'Get List of SLA Policies',
			tags: ['SLA Policies'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.0.0         | Added       |`,
			examples: {
				query: {
					count: 25,
					offset: 50,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								sla: [
									{
										_id: '641daf3d7718f90c810429c8',
										name: 'Minimal',
										description: '2m UI creat',
										dueTimeInMinutes: 2,
										_updatedAt: '2023-03-24T14:10:05.063Z',
									},
									{
										_id: '6417f67528384134ed600dc6',
										name: 'Try',
										description: 'Based on 1 min',
										dueTimeInMinutes: 1,
										_updatedAt: '2023-03-20T06:00:21.736Z',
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
				text: 'The text with which you want to filter the result.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['manage-livechat-sla', 'view-l-room'], operation: 'hasAny' } },
			query: isLivechatPrioritiesProps,
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<PaginatedResult<{ sla: IOmnichannelServiceLevelAgreements[] }>>({
					type: 'object',
					properties: {
						sla: { type: 'array', items: slaResponseSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['sla', 'count', 'offset', 'total', 'success'],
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
				await findSLA({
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
	.post(
		'livechat/sla',
		{
			summary: 'Create SLA Policy',
			tags: ['SLA Policies'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Permission required: \`manage-livechat-sla\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.0.0         | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							name: 'Optimum',
							description: 'OPtimum SLA',
							dueTimeInMinutes: 4,
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								sla: {
									name: 'Optimum',
									description: 'Optimum SLA',
									dueTimeInMinutes: 4,
									_id: '641db89a7718f90c810429cc',
								},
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
								error: "must have required property 'dueTimeInMinutes' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-sla'],
			body: isCreateOrUpdateLivechatSlaProps,
			license: ['livechat-enterprise'],
			response: {
				200: savedSlaResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { name, description, dueTimeInMinutes } = this.bodyParams;

			const newSla = await LivechatEnterprise.saveSLA(
				null,
				{
					name,
					description,
					dueTimeInMinutes,
				},
				this.userId,
			);

			return API.v1.success({ sla: newSla });
		},
	)
	.get(
		'livechat/sla/:slaId',
		{
			summary: 'Get an SLA',
			tags: ['SLA Policies'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Get details of a specific SLA policy.

At least one of the following permissions is required:
  * \`manage-livechat-sla\`
  * \`view-l-room\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.0.0         | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								_id: '641daf3d7718f90c810429c8',
								name: 'Minimal',
								description: '2m UI creat',
								dueTimeInMinutes: 2,
								_updatedAt: '2023-03-24T14:10:05.063Z',
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				slaId: 'The ID of the SLA.',
			},
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['manage-livechat-sla', 'view-l-room'], operation: 'hasAny' } },
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<IOmnichannelServiceLevelAgreements>({
					...slaResponseSchema,
					properties: { ...slaResponseSchema.properties, success: { type: 'boolean', enum: [true] } },
					required: [...slaResponseSchema.required, 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const { slaId } = this.urlParams;

			const sla = await OmnichannelServiceLevelAgreements.findOneById(slaId);

			if (!sla) {
				return API.v1.notFound(`SLA with id ${slaId} not found`);
			}
			return API.v1.success(sla);
		},
	)
	.delete(
		'livechat/sla/:slaId',
		{
			summary: 'Delete an SLA',
			tags: ['SLA Policies'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Permission required: \`manage-livechat-sla\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.0.0         | Added       |`,
			parameterDescriptions: {
				slaId: 'The ID of the SLA.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-sla'],
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { slaId } = this.urlParams;

			await LivechatEnterprise.removeSLA(this.userId, slaId);

			return API.v1.success();
		},
	)
	.put(
		'livechat/sla/:slaId',
		{
			summary: 'Update an SLA',
			tags: ['SLA Policies'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>


Update an existing SLA policy.

Permission required: \`manage-livechat-sla\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.0.0         | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								sla: {
									name: 'Minimal updated',
									description: 'Minimal SLA updated',
									dueTimeInMinutes: 7,
									_updatedAt: '2023-03-24T16:31:34.712Z',
									_id: '641daf3d7718f90c810429c8',
								},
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
								error: "must have required property 'dueTimeInMinutes' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				slaId: 'The ID of the SLA.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-sla'],
			body: isCreateOrUpdateLivechatSlaProps,
			license: ['livechat-enterprise'],
			response: {
				200: savedSlaResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { name, description, dueTimeInMinutes } = this.bodyParams;
			const { slaId } = this.urlParams;

			const updatedSla = await LivechatEnterprise.saveSLA(
				slaId,
				{
					name,
					description,
					dueTimeInMinutes,
				},
				this.userId,
			);

			return API.v1.success({ sla: updatedSla });
		},
	);

type LivechatSlaEndpoints = ExtractRoutesFromAPI<typeof livechatSlaEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatSlaEndpoints {}
}
