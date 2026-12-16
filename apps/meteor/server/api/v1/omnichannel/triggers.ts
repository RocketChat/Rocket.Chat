import type { ILivechatTrigger } from '@rocket.chat/core-typings';
import { LivechatTrigger } from '@rocket.chat/models';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	isGETLivechatTriggersParams,
	isPOSTLivechatTriggersParams,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { findTriggers, findTriggerById, deleteTrigger } from './lib/triggers';

const triggerSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		name: { type: 'string' },
		description: { type: 'string' },
		enabled: { type: 'boolean' },
		runOnce: { type: 'boolean' },
		conditions: { type: 'array', items: { type: 'object' } },
		actions: { type: 'array', items: { type: 'object' } },
		_updatedAt: { type: 'string' },
	},
	required: ['_id', 'name', 'description', 'enabled', 'runOnce', 'conditions', 'actions'],
};

const livechatTriggersEndpoints = API.v1
	.get(
		'livechat/triggers',
		{
			summary: 'Get List of Livechat Triggers',
			tags: ['Livechat Triggers'],
			description: `Permission required: \`view-livechat-manager\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.2.0             | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								triggers: [
									{
										_id: 'Lk52shJFYyb55trw8',
										name: 'test',
										description: 'test',
										enabled: true,
										runOnce: true,
										conditions: [
											{
												name: 'page-url',
												value: '',
											},
										],
										actions: [
											{
												name: 'send-message',
												params: {
													sender: '',
													msg: '',
												},
											},
										],
										_updatedAt: '2019-10-04T15:36:29.695Z',
									},
								],
								count: 1,
								offset: 0,
								total: 1,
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
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETLivechatTriggersParams,
			response: {
				200: ajv.compile<PaginatedResult<{ triggers: ILivechatTrigger[] }>>({
					type: 'object',
					properties: {
						triggers: { type: 'array', items: triggerSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['triggers', 'count', 'offset', 'total', 'success'],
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

			const triggers = await findTriggers({
				pagination: {
					offset,
					count,
					sort,
				},
			});

			return API.v1.success(triggers);
		},
	)
	.post(
		'livechat/triggers',
		{
			summary: 'Create or Update Livechat Triggers',
			tags: ['Livechat Triggers'],
			description: `Permission required: \`view-livechat-manager\`

See the <a href="https://docs.rocket.chat/docs/livechat-triggers" target="_blank">Livechat Triggers</a> guide for more information.`,
			examples: {
				body: {
					'Example 1': {
						value: {
							name: 'api-trigger',
							description: 'testing create trigger endpoint',
							enabled: false,
							runOnce: true,
							conditions: [
								{
									name: 'chat-opened-by-visitor',
									value: 0,
								},
							],
							actions: [
								{
									name: 'send-message',
									params: {
										sender: 'queue',
										msg: 'hello world',
									},
								},
							],
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'description' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'must be equal to one of the allowed values [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			body: isPOSTLivechatTriggersParams,
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id, name, description, enabled, runOnce, conditions, actions } = this.bodyParams;

			if (_id) {
				await LivechatTrigger.updateById(_id, { name, description, enabled, runOnce, conditions, actions });
			} else {
				await LivechatTrigger.insertOne({ name, description, enabled, runOnce, conditions, actions });
			}

			return API.v1.success();
		},
	)
	.get(
		'livechat/triggers/:_id',
		{
			summary: 'Get Livechat Trigger',
			tags: ['Livechat Triggers'],
			description: `Get the details about a specific trigger.
Permission required: \`view-livechat-manager\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.2.0             | Added       |`,
			examples: {
				params: {
					_id: 'Lk52shJFYyb55trw8',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								trigger: {
									_id: 'Lk52shJFYyb55trw8',
									name: 'test',
									description: 'test',
									enabled: true,
									runOnce: true,
									conditions: [
										{
											name: 'page-url',
											value: '',
										},
									],
									actions: [
										{
											name: 'send-message',
											params: {
												sender: '',
												msg: '',
											},
										},
									],
									_updatedAt: '2019-10-04T15:36:29.695Z',
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'The trigger ID.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			response: {
				200: ajv.compile<{ trigger: ILivechatTrigger | null }>({
					type: 'object',
					properties: {
						trigger: { ...triggerSchema, nullable: true },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['trigger', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const trigger = await findTriggerById({
				triggerId: this.urlParams._id,
			});

			return API.v1.success({
				trigger,
			});
		},
	)
	.delete(
		'livechat/triggers/:_id',
		{
			summary: 'Delete a trigger',
			tags: ['Livechat Triggers'],
			description: 'Permission required: `view-livechat-manager`',
			examples: {
				params: {
					_id: 'Lk52shJFYyb55trw8',
				},
			},
			parameterDescriptions: {
				_id: 'The trigger ID.',
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			await deleteTrigger({
				triggerId: this.urlParams._id,
			});

			return API.v1.success();
		},
	);

type LivechatTriggersEndpoints = ExtractRoutesFromAPI<typeof livechatTriggersEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatTriggersEndpoints {}
}
