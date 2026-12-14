import type { IOmnichannelCannedResponse } from '@rocket.chat/core-typings';
import {
	ajv,
	isPOSTCannedResponsesProps,
	isCannedResponsesProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';

import { API } from '../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../server/api/lib/getPaginationItems';
import { removeCannedResponse } from '../../meteor-methods/removeCannedResponse';
import { saveCannedResponse } from '../../meteor-methods/saveCannedResponse';
import { findAllCannedResponses, findAllCannedResponsesFilter, findOneCannedResponse } from '../lib/canned-responses';

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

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
			authRequired: true,
			permissionsRequired: { GET: ['view-canned-responses'] },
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
			authRequired: true,
			permissionsRequired: { POST: ['save-canned-responses'] },
			body: isPOSTCannedResponsesProps,
			license: ['canned-responses'],
			response: {
				200: successResponseSchema,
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
			authRequired: true,
			permissionsRequired: { GET: ['view-canned-responses'] },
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
			authRequired: true,
			permissionsRequired: { DELETE: ['remove-canned-responses'] },
			license: ['canned-responses'],
			response: {
				200: successResponseSchema,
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
