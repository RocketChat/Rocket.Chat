import type { ILivechatPriority } from '@rocket.chat/core-typings';
import { LivechatPriority } from '@rocket.chat/models';
import {
	ajv,
	isGETLivechatPrioritiesParams,
	isPUTLivechatPriority,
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
import { notifyOnLivechatPriorityChanged } from '../../../../../server/lib/notifyListener';
import { findPriority, updatePriority } from './lib/priorities';

const priorityResponseSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		name: { type: 'string' },
		i18n: { type: 'string' },
		sortItem: { type: 'number' },
		dirty: { type: 'boolean' },
		_updatedAt: { type: 'string' },
	},
	required: ['_id', 'i18n', 'sortItem', 'dirty'],
	additionalProperties: false,
};

const livechatPrioritiesEndpoints = API.v1
	.get(
		'livechat/priorities',
		{
			summary: 'Get List of Priorities',
			tags: ['Omnichannel Priorities'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Retrieves list of existing <a href='https://docs.rocket.chat/docs/priorities' target='_blank'>priorities</a>. At least one of the following permissions is required:
  * \`manage-livechat-priorities\`
  * \`view-l-room\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.0.0         | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								priorities: [
									{
										_id: '64007cc2fa0ed7dd905092e3',
										i18n: 'Lowest',
										sortItem: 5,
										dirty: false,
									},
									{
										_id: '64007cc2fa0ed7dd905092e4',
										i18n: 'Low',
										sortItem: 4,
										dirty: false,
									},
									{
										_id: '64007cc2fa0ed7dd905092e5',
										i18n: 'Medium',
										sortItem: 3,
										dirty: false,
									},
									{
										_id: '64007cc2fa0ed7dd905092e6',
										i18n: 'High',
										sortItem: 2,
										dirty: false,
									},
									{
										_id: '64007cc2fa0ed7dd905092e7',
										i18n: 'Highest',
										sortItem: 1,
										dirty: false,
									},
								],
								count: 5,
								offset: 0,
								total: 5,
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
				text: 'Filter the search result with the text.',
			},
			authRequired: true,
			query: isGETLivechatPrioritiesParams,
			permissionsRequired: { GET: { permissions: ['manage-livechat-priorities', 'view-l-room'], operation: 'hasAny' } },
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<PaginatedResult<{ priorities: ILivechatPriority[] }>>({
					type: 'object',
					properties: {
						priorities: { type: 'array', items: priorityResponseSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['priorities', 'count', 'offset', 'total', 'success'],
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
				await findPriority({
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
		'livechat/priorities/:priorityId',
		{
			summary: 'Get a Priority',
			tags: ['Omnichannel Priorities'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Get details of a specific priority.
At least one of the following permissions is required:
  * \`manage-livechat-priorities\`
  * \`view-l-room\`

### Changelog
| Version | Description  |
| ------- |--------------|
| 6.0.0  | Added         |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								_id: '64007cc2fa0ed7dd905092e3',
								i18n: 'Lowest',
								sortItem: 5,
								dirty: false,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				priorityId: 'The priority ID.',
			},
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['manage-livechat-priorities', 'view-l-room'], operation: 'hasAny' } },
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<ILivechatPriority>({
					...priorityResponseSchema,
					properties: { ...priorityResponseSchema.properties, success: { type: 'boolean', enum: [true] } },
					required: [...priorityResponseSchema.required, 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const { priorityId } = this.urlParams;
			const priority = await LivechatPriority.findOneById(priorityId);

			if (!priority) {
				return API.v1.notFound(`Priority with id ${priorityId} not found`);
			}

			return API.v1.success(priority);
		},
	)
	.put(
		'livechat/priorities/:priorityId',
		{
			summary: 'Update Priority',
			tags: ['Omnichannel Priorities'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Update an existing priority.
Permission required: \`manage-livechat-priorities\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.0.0         | Added       |`,
			examples: {
				params: {
					priorityId: '64007cc2fa0ed7dd905092e3',
				},
				body: {
					'Example 1': {
						value: {
							name: 'Very low',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'must match exactly one schema in oneOf [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				priorityId: 'The priority ID.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-priorities'],
			body: isPUTLivechatPriority,
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { priorityId } = this.urlParams;

			await updatePriority(priorityId, this.bodyParams);

			void notifyOnLivechatPriorityChanged({ _id: priorityId, ...this.bodyParams });

			return API.v1.success();
		},
	)
	.post(
		'livechat/priorities.reset',
		{
			summary: 'Reset Priorities',
			tags: ['Omnichannel Priorities'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

This endpoint resets all priorities back to default.
Permission required: \`manage-livechat-priorities\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.0.0         | Added       |`,
			authRequired: true,
			permissionsRequired: ['manage-livechat-priorities'],
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!(await LivechatPriority.canResetPriorities())) {
				return API.v1.failure();
			}

			const eligiblePriorities = (await LivechatPriority.findByDirty().toArray()).map(({ _id }) => _id);

			await LivechatPriority.resetPriorities(eligiblePriorities);

			eligiblePriorities.forEach((_id) => notifyOnLivechatPriorityChanged({ _id, name: undefined }));

			return API.v1.success();
		},
	)
	.get(
		'livechat/priorities.reset',
		{
			summary: 'Check Priority Reset',
			tags: ['Omnichannel Priorities'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Use this endpoint to check whether or not you can reset the priorities or not. You cannot reset priorities if the values are already in the default state. Once you edit the priorities, you get the option to reset them. Permission required: \`manage-livechat-priorities\``,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								reset: true,
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-priorities'],
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<{ reset: boolean }>({
					type: 'object',
					properties: {
						reset: { type: 'boolean' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['reset', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			return API.v1.success({ reset: await LivechatPriority.canResetPriorities() });
		},
	);

type LivechatPrioritiesEndpoints = ExtractRoutesFromAPI<typeof livechatPrioritiesEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatPrioritiesEndpoints {}
}
