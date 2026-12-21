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

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { LivechatEnterprise } from '../../../lib/omnichannel/LivechatEnterprise';
import { findTags, findTagById } from './lib/tags';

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
			summary: 'Get List of Tags',
			tags: ['Omnichannel Tags'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Retrieves list of <a href='https://docs.rocket.chat/docs/tags' target='_blank'>tags</a>. Here are some important details to note when retrieving tags:
- By default, only tags not linked to any department are returned.
- To retrieve all tags in the workspace, set the \`viewAll\` parameter to \`true\`.
- If a \`department\` is specified, the response includes both the tags associated with that department and those not linked to any department.

At least one of the following permissions is required:
  * \`view-l-room\`
  * \`manage-livechat-tags\``,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								tags: [
									{
										_id: 'nNJntq2n6GBdR8JC4',
										name: '331',
										numDepartments: 2,
										departments: ['kxL4qaa29SMpy3ZXG', 'WRY3EFGAT9Xh5NFBv'],
										_updatedAt: '2022-11-28T07:17:31.973Z',
										description: 'xfgh',
									},
									{
										_id: 'bhA8DPhSdeBEJ2C94',
										name: 'QA-Passed',
										numDepartments: 0,
										departments: [],
										_updatedAt: '2022-08-30T12:14:54.173Z',
									},
									{
										_id: 'b8mvKqZXiAw36pDqE',
										name: 'VoIP',
										description: 'voip test',
										numDepartments: 0,
										departments: [],
										_updatedAt: '2022-03-01T06:27:43.113Z',
									},
									{
										_id: 'GR6zxTM5PMHxGwud6',
										name: 't1',
										description: 'test1',
										numDepartments: 1,
										departments: ['kxL4qaa29SMpy3ZXG'],
										_updatedAt: '2023-01-04T14:02:29.038Z',
									},
								],
								count: 4,
								offset: 0,
								total: 4,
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
				text: 'Filter the search result with the text.',
				department: 'Enter the department ID.',
				viewAll: 'Select whether you want to view all tags.',
				sort: `Sort tags in ascending (\`1\`) or descending (\`-1\`) order. The options are:
 * \`name\`: Sort by tag name. \`sort={"name": 1}\` (default) or \`sort={"name": -1}\`
 * \`description\`: Sort by tag description. \`sort={"description": 1}\` or \`sort={"description": -1}\`
 * \`numDepartments\`: Sort by number of departments associated with the tag.
 * \`_createdAt\`: Sort by date of tag creation.
 * \`_updatedAt\`: Sort by the update timestamp.`,
			},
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
			summary: 'Get a Tag',
			tags: ['Omnichannel Tags'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

At least one of the following permissions is required:
  * \`view-l-room\`
  * \`manage-livechat-tags\``,
			examples: {
				params: {
					tagId: 'pXkCRLGxD34y2FEZq',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								_id: 'nNJntq2n6GBdR8JC4',
								name: '331',
								numDepartments: 2,
								departments: ['kxL4qaa29SMpy3ZXG', 'WRY3EFGAT9Xh5NFBv'],
								_updatedAt: '2022-11-28T07:17:31.973Z',
								description: 'test',
								success: true,
							},
						},
					},
					404: {
						'Example 1': {
							value: {
								success: false,
								error: 'Tag not found',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				tagId: 'The tag ID.',
			},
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
			summary: 'Create a Tag',
			tags: ['Omnichannel Tags'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto"></div>

Use this endpoint to create an Omnichannel tag. Permission required: \`manage-livechat-tags\``,
			examples: {
				body: {
					'Example 1': {
						value: {
							tagData: {
								name: 'apiTag',
								description: 'testing',
							},
							tagDepartments: ['TEST-DEPT'],
							_id: '69536b7a6ff48667974be86b',
						},
					},
				},
				response: {
					200: {
						'New tag created': {
							value: {
								name: 'apiTag01',
								description: 'testing api endpoint',
								numDepartments: 1,
								departments: ['TEST-DEPT'],
								_id: '69536ca06ff48667974be86d',
								success: true,
							},
						},
						'Updated existing tag': {
							value: {
								name: 'apiTag-updated',
								description: 'testing api endpoint',
								numDepartments: 1,
								departments: ['TEST-DEPT'],
								_updatedAt: '2025-12-30T06:06:00.995Z',
								_id: '69536b7a6ff48667974be86b',
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								errorType: 'error-invalid-params',
								error: "must have required property 'tagData'",
							},
						},
					},
				},
			},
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
			summary: 'Delete a tag',
			tags: ['Omnichannel Tags'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

This endpoint is used to delete an Omnichannel tag from the workspace. Permission required: \`manage-livechat-tags\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|7.12.0         | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							id: '682223ba30c9c71254e46012',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'Tag not found',
							},
						},
					},
				},
			},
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
