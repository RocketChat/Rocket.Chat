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
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { findTriggers, findTriggerById, deleteTrigger } from './lib/triggers';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';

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

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const livechatTriggersEndpoints = API.v1
	.get(
		'livechat/triggers',
		{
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
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			body: isPOSTLivechatTriggersParams,
			response: {
				200: successResponseSchema,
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
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			response: {
				200: successResponseSchema,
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
