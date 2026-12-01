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
import { findLivechatCustomFields, findCustomFieldById } from './lib/customFields';
import { findGuest } from './lib/livechat';
import { getPaginationItems } from '../../lib/getPaginationItems';

const customFieldSchema = {
	type: 'object',
	properties: { _id: { type: 'string' }, label: { type: 'string' }, scope: { type: 'string' }, visibility: { type: 'string' } },
	required: ['_id', 'label', 'scope', 'visibility'],
};

const livechatCustomFieldsEndpoints = API.v1
	.post(
		'livechat/custom.field',
		{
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
