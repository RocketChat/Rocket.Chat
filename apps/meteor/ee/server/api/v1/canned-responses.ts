import type { IOmnichannelCannedResponse } from '@rocket.chat/core-typings';
import {
	ajv,
	isPOSTCannedResponsesProps,
	isCannedResponsesProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';

import { API } from '../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../server/api/lib/getPaginationItems';
import { removeCannedResponse } from '../../meteor-methods/removeCannedResponse';
import { saveCannedResponse } from '../../meteor-methods/saveCannedResponse';
import { findAllCannedResponses, findAllCannedResponsesFilter, findOneCannedResponse } from '../lib/canned-responses';

const cannedResponseSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		shortcut: { type: 'string' },
		text: { type: 'string' },
		scope: { type: 'string' },
		tags: { type: 'array', items: { type: 'string' } },
		userId: { type: 'string' },
		departmentId: { type: 'string' },
		createdBy: {
			type: 'object',
			properties: { _id: { type: 'string' }, username: { type: 'string' } },
			additionalProperties: true,
		},
		_createdAt: { type: 'string' },
		_updatedAt: { type: 'string' },
	},
	required: ['_id', 'shortcut', 'text', 'scope'],
	additionalProperties: true,
};

const cannedResponsesEndpoints = API.v1
	.get(
		'canned-responses.get',
		{
			summary: 'Get User Canned Responses',
			tags: ['Canned Responses'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Get a list of all canned responses in the workspace that belong to the current user scope.

Permission required: \`view-canned-responses\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|1.0.0         | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								responses: [
									{
										_id: '6470086ba8c3a3ba32d0fb1b',
										shortcut: 'department-checking',
										text: 'This is check test for departmental canned response',
										scope: 'global',
										departmentId: '64181a0728384134ed600dcc',
										createdBy: {
											_id: '2tTEqR7ZNMJ4HGGNa',
											username: 'testroxie',
										},
										_createdAt: '2023-05-26T01:16:27.848Z',
										_updatedAt: '2023-05-26T01:16:27.848Z',
									},
									{
										_id: '647009e1a8c3a3ba32d0fb1f',
										shortcut: 'admin-checking',
										text: 'This is check test for departmental canned response',
										scope: 'department',
										departmentId: '64181a0728384134ed600dcc',
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'kim.jane',
										},
										_createdAt: '2023-05-26T01:22:41.104Z',
										_updatedAt: '2023-05-26T01:22:41.104Z',
									},
									{
										_id: '647009fba8c3a3ba32d0fb21',
										shortcut: 'admin-checking3',
										text: 'This is check test for departmental canned response',
										scope: 'global',
										departmentId: '64181a0728384134ed600dcc',
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'doe.john',
										},
										_createdAt: '2023-05-26T01:23:07.374Z',
										_updatedAt: '2023-05-26T01:23:07.374Z',
									},
								],
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['view-canned-responses'],
			license: ['canned-responses'],
			response: {
				200: ajv.compile<{ responses: IOmnichannelCannedResponse[] }>({
					type: 'object',
					properties: {
						responses: { type: 'array', items: cannedResponseSchema },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['responses', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			return API.v1.success({
				responses: await findAllCannedResponses({ userId: this.userId }),
			});
		},
	)
	.get(
		'canned-responses',
		{
			summary: 'List All Canned Responses',
			tags: ['Canned Responses'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Get a list of all canned responses in the workspace.

Permissions required:
- \`view-canned-responses\`
- \`view-all-canned-responses\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Removed the \`fields\` parameter.       |
|1.0.0            | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								cannedResponses: [
									{
										_id: '646c747ca8c3a3ba32d0e2e8',
										shortcut: 'Denied',
										text: 'This is an example',
										scope: 'global',
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'kim.jane',
										},
										_createdAt: '2023-05-23T08:08:28.241Z',
										_updatedAt: '2023-05-23T08:08:28.241Z',
									},
									{
										_id: '646c6ed9a8c3a3ba32d0e2db',
										shortcut: 'my-new-canned',
										text: 'This is an example',
										scope: 'global',
										tags: ['failed', 'card'],
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'doe.john',
										},
										_createdAt: '2023-05-23T07:44:25.912Z',
										_updatedAt: '2023-05-23T07:44:25.912Z',
									},
									{
										_id: '646c7350a8c3a3ba32d0e2e0',
										shortcut: 'my-new-canned-',
										text: 'This is an example',
										scope: 'hi',
										tags: ['failed', 'card'],
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'jane.mary',
										},
										_createdAt: '2023-05-23T08:03:28.148Z',
										_updatedAt: '2023-05-23T08:03:28.148Z',
									},
								],
								count: 3,
								offset: 0,
								total: 3,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				shortcut: 'The shortcut to trigger the message snippet.',
				text: 'The message snippet.',
				scope: 'The scope of the canned response. It can either be `global`, `user`, or `department`.',
				tags: 'The tags for your canned response.',
				departmentId: 'The department ID where the canned response belongs to. It is required if the `scope` is `department`.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				createdBy: 'The user ID who created the canned response.',
			},
			authRequired: true,
			permissionsRequired: ['view-canned-responses'],
			query: isCannedResponsesProps,
			license: ['canned-responses'],
			response: {
				200: ajv.compile<PaginatedResult<{ cannedResponses: IOmnichannelCannedResponse[] }>>({
					type: 'object',
					properties: {
						cannedResponses: { type: 'array', items: cannedResponseSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['cannedResponses', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort, fields } = await this.parseJsonQuery();
			const { shortcut, text, scope, tags, departmentId, createdBy } = this.queryParams;
			const { cannedResponses, total } = await findAllCannedResponsesFilter({
				shortcut,
				text,
				scope,
				tags,
				departmentId,
				userId: this.userId,
				createdBy,
				options: {
					sort,
					offset,
					count,
					fields,
				},
			});
			return API.v1.success({
				cannedResponses,
				count: cannedResponses.length,
				offset,
				total,
			});
		},
	)
	.post(
		'canned-responses',
		{
			summary: 'Create or Update a Canned Response',
			tags: ['Canned Responses'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

To create and update <a href='https://docs.rocket.chat/docs/canned-responses' target='_blank'>canned responses</a>, the following permissions are required:
* \`save-canned-responses\`
* \`save-all-canned-responses\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|1.0.0         | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							shortcut: 'test-canned',
							text: 'This is an example test for canned response',
							scope: 'global',
							tags: ['tag1', 'tag2'],
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'shortcut' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'scope' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: 'Shortcut provided already exists [error-invalid-shortcut]',
								errorType: 'error-invalid-shortcut',
								details: {
									method: 'saveCannedResponse',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['save-canned-responses'],
			body: isPOSTCannedResponsesProps,
			license: ['canned-responses'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id, shortcut, text, scope, departmentId, tags } = this.bodyParams;
			await saveCannedResponse(
				this.userId,
				{
					shortcut,
					text,
					scope,
					...(tags && { tags }),
					...(departmentId && { departmentId }),
				},
				_id,
			);
			return API.v1.success();
		},
	)
	.get(
		'canned-responses/:_id',
		{
			summary: 'Get a Canned Response',
			tags: ['Canned Responses'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Get a specific canned response.

Permission required: \`view-canned-responses\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.0.0            | Added       |`,
			examples: {
				params: {
					_id: 'EwmbZ9nLSx7kFamYB',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								cannedResponse: {
									_id: 'EwmbZ9nLSx7kFamYB',
									shortcut: 'user',
									text: 'Meu 32423423423423423',
									scope: 'user',
									userId: '9L3wuBXKpbAWdfgx8',
									createdBy: {
										_id: '9L3wuBXKpbAWdfgx8',
										username: 'rafael.ferreira',
									},
									_createdAt: '2021-05-26T18:59:17.929Z',
									_updatedAt: '2021-05-26T18:59:17.929Z',
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: "The canned response's ID.",
			},
			authRequired: true,
			permissionsRequired: ['view-canned-responses'],
			license: ['canned-responses'],
			response: {
				200: ajv.compile<{ cannedResponse: IOmnichannelCannedResponse }>({
					type: 'object',
					properties: {
						cannedResponse: cannedResponseSchema,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['cannedResponse', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const { _id } = this.urlParams;
			const cannedResponse = await findOneCannedResponse({
				userId: this.userId,
				_id,
			});

			if (!cannedResponse) {
				return API.v1.notFound();
			}

			return API.v1.success({ cannedResponse });
		},
	)
	.delete(
		'canned-responses/:_id',
		{
			summary: 'Delete a Canned Response',
			tags: ['Canned Responses'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Use this endpoint to delete a canned response. Permission required: \`remove-canned-responses\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|7.12.0            | Added       |`,
			examples: {
				params: {
					_id: 'EwmbZ9nLSx7kFamYB',
				},
			},
			parameterDescriptions: {
				_id: "The canned response's ID.",
			},
			authRequired: true,
			permissionsRequired: ['remove-canned-responses'],
			license: ['canned-responses'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id } = this.urlParams;
			await removeCannedResponse(this.userId, _id);
			return API.v1.success();
		},
	);

type CannedResponsesEndpoints = ExtractRoutesFromAPI<typeof cannedResponsesEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends CannedResponsesEndpoints {}
}
