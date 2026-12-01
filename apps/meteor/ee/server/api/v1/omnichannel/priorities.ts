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
} from '@rocket.chat/rest-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';

import { findPriority, updatePriority } from './lib/priorities';
import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { notifyOnLivechatPriorityChanged } from '../../../../../server/lib/notifyListener';

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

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
			authRequired: true,
			permissionsRequired: { PUT: { permissions: ['manage-livechat-priorities'], operation: 'hasAny' } },
			body: isPUTLivechatPriority,
			license: ['livechat-enterprise'],
			response: {
				200: successResponseSchema,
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
			authRequired: true,
			permissionsRequired: { POST: { permissions: ['manage-livechat-priorities'], operation: 'hasAny' } },
			license: ['livechat-enterprise'],
			response: {
				200: successResponseSchema,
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
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['manage-livechat-priorities'], operation: 'hasAny' } },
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
