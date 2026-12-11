import type { FindTagsResult, ILivechatTag } from '@rocket.chat/core-typings';
import {
	ajv,
	isLivechatTagsListProps,
	isPOSTLivechatTagsSaveParams,
	POSTLivechatTagsSaveSuccessResponse,
	isPOSTLivechatTagsDeleteParams,
	POSTLivechatTagsDeleteSuccessResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { findTags, findTagById } from './lib/tags';
import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { LivechatEnterprise } from '../../../lib/omnichannel/LivechatEnterprise';

const tagResponseSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		name: { type: 'string' },
		description: { type: 'string' },
		numDepartments: { type: 'number' },
		departments: { type: 'array', items: { type: 'string' } },
		_updatedAt: { type: 'string' },
	},
	required: ['_id', 'name', 'numDepartments', 'departments', '_updatedAt'],
	additionalProperties: false,
};

const livechatTagsEndpoints = API.v1
	.get(
		'livechat/tags',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-l-room', 'manage-livechat-tags'], operation: 'hasAny' } },
			license: ['livechat-enterprise'],
			query: isLivechatTagsListProps,
			response: {
				200: ajv.compile<FindTagsResult>({
					type: 'object',
					properties: {
						tags: { type: 'array', items: tagResponseSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['tags', 'count', 'offset', 'total', 'success'],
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
			const { text, viewAll, department } = this.queryParams;

			return API.v1.success(
				await findTags({
					userId: this.userId,
					text,
					department,
					viewAll: viewAll === 'true',
					pagination: {
						offset,
						count,
						sort: typeof sort === 'string' ? JSON.parse(sort || '{}') : sort,
					},
				}),
			);
		},
	)
	.get(
		'livechat/tags/:tagId',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-l-room', 'manage-livechat-tags'], operation: 'hasAny' } },
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<ILivechatTag>({
					...tagResponseSchema,
					properties: { ...tagResponseSchema.properties, success: { type: 'boolean', enum: [true] } },
					required: [...tagResponseSchema.required, 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const { tagId } = this.urlParams;

			const tag = await findTagById({
				userId: this.userId,
				tagId,
			});

			if (!tag) {
				return API.v1.notFound('Tag not found');
			}

			return API.v1.success(tag);
		},
	)
	.post(
		'livechat/tags.save',
		{
			response: {
				200: POSTLivechatTagsSaveSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-tags'],
			license: ['livechat-enterprise'],
			body: isPOSTLivechatTagsSaveParams,
		},
		async function action() {
			const { _id, tagData, tagDepartments } = this.bodyParams;

			const result = await LivechatEnterprise.saveTag(_id, tagData, tagDepartments);

			return API.v1.success(result);
		},
	)
	.post(
		'livechat/tags.delete',
		{
			response: {
				200: POSTLivechatTagsDeleteSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-tags'],
			license: ['livechat-enterprise'],
			body: isPOSTLivechatTagsDeleteParams,
		},
		async function action() {
			const { id } = this.bodyParams;

			await LivechatEnterprise.removeTag(id);

			return API.v1.success();
		},
	);

type LivechatTagsEndpoints = ExtractRoutesFromAPI<typeof livechatTagsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatTagsEndpoints {}
}
