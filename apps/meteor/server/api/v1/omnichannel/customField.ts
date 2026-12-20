import type { ILivechatCustomField } from '@rocket.chat/core-typings';
import { LivechatCustomField } from '@rocket.chat/models';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	isLivechatCustomFieldsProps,
	isPOSTLivechatCustomFieldParams,
	isPOSTLivechatCustomFieldsParams,
	isPOSTLivechatRemoveCustomFields,
	isPOSTLivechatSaveCustomFieldsParams,
	POSTLivechatRemoveCustomFieldSuccess,
	POSTLivechatSaveCustomFieldSuccess,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { setCustomFields, setMultipleCustomFields } from '../../../lib/omnichannel/custom-fields';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { findLivechatCustomFields, findCustomFieldById } from './lib/customFields';
import { findGuest } from './lib/livechat';

const customFieldSchema = {
	type: 'object',
	properties: { _id: { type: 'string' }, label: { type: 'string' }, scope: { type: 'string' }, visibility: { type: 'string' } },
	required: ['_id', 'label', 'scope', 'visibility'],
};

const livechatCustomFieldsEndpoints = API.v1
	.post(
		'livechat/custom.field',
		{
			summary: 'Send Custom Field Value',
			tags: ['Omnichannel Custom Fields'],
			description: `Send the value for a custom field.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.70.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							token: 'iNKE8a6k6cjbqWhWd',
							key: 'address',
							value: 'Rocket.Chat Avenue',
							overwrite: true,
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								field: {
									key: 'address',
									value: 'Rocket.Chat Avenue',
									overwrite: true,
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'key' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			body: isPOSTLivechatCustomFieldParams,
			response: {
				200: ajv.compile<{ field: { key: string; value: string; overwrite: boolean } }>({
					type: 'object',
					properties: {
						field: {
							type: 'object',
							properties: { key: { type: 'string' }, value: { type: 'string' }, overwrite: { type: 'boolean' } },
							required: ['key', 'value', 'overwrite'],
							additionalProperties: false,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['field', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { token, key, value, overwrite } = this.bodyParams;
			const guest = await findGuest(token);
			if (!guest) {
				throw new Error('invalid-token');
			}

			await setCustomFields({ token, key, value, overwrite });

			return API.v1.success({ field: { key, value, overwrite } });
		},
	)
	.post(
		'livechat/custom.fields',
		{
			summary: 'Send Array of Custom Field Values',
			tags: ['Omnichannel Custom Fields'],
			description: `Send an array of values for different custom fields.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.70.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							token: 'iNKE8a6k6cjbqWhWd',
							customFields: [
								{
									key: 'address',
									value: 'Rocket.Chat Avenue',
									overwrite: true,
								},
							],
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								fields: [
									{
										Key: 'address',
										value: 'Rocket.Chat Avenue',
										overwrite: true,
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
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'key' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			body: isPOSTLivechatCustomFieldsParams,
			response: {
				200: ajv.compile<{ fields: { Key: string; value: string; overwrite: boolean }[] }>({
					type: 'object',
					properties: {
						fields: {
							type: 'array',
							items: {
								type: 'object',
								properties: { Key: { type: 'string' }, value: { type: 'string' }, overwrite: { type: 'boolean' } },
								required: ['Key', 'value', 'overwrite'],
								additionalProperties: false,
							},
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['fields', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { token } = this.bodyParams;
			const visitor = await findGuest(token);
			if (!visitor) {
				throw new Error('invalid-token');
			}

			const result = await setMultipleCustomFields({ visitor, customFields: this.bodyParams.customFields });

			return API.v1.success({
				fields: result.map(({ key, value, overwrite }) => ({ Key: key, value, overwrite })),
			});
		},
	)
	.get(
		'livechat/custom-fields',
		{
			summary: 'Get Omnichannel Custom Fields',
			tags: ['Omnichannel Custom Fields'],
			description: `Get a list of the Omnichannel custom fields.
Permission required: \`view-l-room\`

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
								customFields: [
									{
										_id: 'address',
										label: 'address',
										scope: 'visitor',
										visibility: 'visible',
										regexp: '',
										searchable: true,
										type: 'input',
										required: false,
										defaultValue: '',
										options: '',
										public: true,
										_updatedAt: '2023-10-30T13:43:09.408Z',
										id: 'address',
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
				text: 'Enter the text to filter the search result.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isLivechatCustomFieldsProps,
			response: {
				200: ajv.compile<PaginatedResult<{ customFields: ILivechatCustomField[] }>>({
					type: 'object',
					properties: {
						customFields: { type: 'array', items: customFieldSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['customFields', 'count', 'offset', 'total', 'success'],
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

			const customFields = await findLivechatCustomFields({
				text,
				pagination: {
					offset,
					count,
					sort,
				},
			});

			return API.v1.success(customFields);
		},
	)
	.get(
		'livechat/custom-fields/:_id',
		{
			summary: 'Get Custom Field Information',
			tags: ['Omnichannel Custom Fields'],
			description: `Get details about a specific custom field.
Permission required: \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.4.0             | Added       |`,
			examples: {
				params: {
					_id: 'address',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								customField: {
									_id: 'address',
									label: 'address',
									scope: 'visitor',
									visibility: 'visible',
									regexp: '',
									searchable: true,
									type: 'input',
									required: false,
									defaultValue: '',
									options: '',
									public: true,
									_updatedAt: '2023-10-30T13:43:09.408Z',
									id: 'address',
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'The custom field ID.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			response: {
				200: ajv.compile<{ customField: ILivechatCustomField | null }>({
					type: 'object',
					properties: { customField: { ...customFieldSchema, nullable: true }, success: { type: 'boolean', enum: [true] } },
					required: ['customField', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { customField } = await findCustomFieldById({ customFieldId: this.urlParams._id });

			return API.v1.success({
				customField,
			});
		},
	)
	.post(
		'livechat/custom-fields.save',
		{
			summary: 'Create Omnichannel Custom Field',
			tags: ['Omnichannel Custom Fields'],
			description: `Create a new Omnichannel custom field or update an existing custom field. You can refer to the <a href='https://docs.rocket.chat/docs/omnichannel-custom-fields' target='_blank'>Omnichannel Custom Fields</a> user guide for details.

Permission required: \`view-livechat-manager\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
|7.11.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							customFieldData: {
								field: 'new1',
								label: 'new11',
								visibility: true,
								scope: 'visitor',
								type: 'select',
								searchable: true,
								regexp: '',
								required: false,
								defaultValue: '',
								options: 'optionA, optionB',
								public: true,
							},
						},
					},
				},
				response: {
					200: {
						Example: {
							value: {
								customField: {
									label: 'address11',
									scope: 'visitor',
									visibility: 'hidden',
									type: 'input',
									searchable: true,
									regexp: '',
									required: false,
									defaultValue: '',
									options: '',
									public: true,
									_updatedAt: '2025-10-06T06:52:40.102Z',
								},
								success: true,
							},
						},
					},
					403: {
						Example: {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			response: {
				200: POSTLivechatSaveCustomFieldSuccess,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'], // is this permission appropriate for the targeted action?
			body: isPOSTLivechatSaveCustomFieldsParams,
		},
		async function action() {
			const { customFieldId, customFieldData } = this.bodyParams;

			if (customFieldId) {
				const customField = await LivechatCustomField.findOneById(customFieldId);
				if (!customField) {
					return API.v1.failure('Custom Field Not found');
				}
			}

			if (!customFieldId) {
				const customField = await LivechatCustomField.findOneById(customFieldData.field);
				if (customField) {
					return API.v1.failure('Custom Field already exists');
				}
			}

			const { field, label, scope, visibility, ...extraData } = customFieldData;
			const result = await LivechatCustomField.createOrUpdateCustomField(customFieldId, field, label, scope, visibility, {
				...extraData,
			});

			return API.v1.success({ customField: result });
		},
	)
	.post(
		'livechat/custom-fields.delete',
		{
			summary: 'Delete Omnichannel Custom Field',
			tags: ['Omnichannel Custom Fields'],
			description: `Delete an Omnichannel custom field entry. Permission required: \`view-livechat-manager\`. (On the workspace UI, go to **Manage** > **Workspace** > **Permissions**. Search for the \`View Omnichannel Manager\` permission. By default, livechat managers and agents have this permission.)

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
|7.11.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							customFieldId: 'class',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								errorType: 'error-invalid-params',
								error: "must have required property 'customFieldId'",
							},
						},
					},
					403: {
						'Example 1': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			response: {
				200: POSTLivechatRemoveCustomFieldSuccess,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'], // is this permission appropriate for the targeted action?
			body: isPOSTLivechatRemoveCustomFields,
		},
		async function action() {
			const { customFieldId } = this.bodyParams;

			const result = await LivechatCustomField.removeById(customFieldId);
			if (result.deletedCount === 0) {
				return API.v1.failure('Custom field not found');
			}

			return API.v1.success();
		},
	);

type LivechatCustomFieldsEndpoints = ExtractRoutesFromAPI<typeof livechatCustomFieldsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatCustomFieldsEndpoints {}
}
