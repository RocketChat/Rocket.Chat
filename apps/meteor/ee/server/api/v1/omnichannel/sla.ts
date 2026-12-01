import type { IOmnichannelServiceLevelAgreements } from '@rocket.chat/core-typings';
import { OmnichannelServiceLevelAgreements } from '@rocket.chat/models';
import {
	ajv,
	isLivechatPrioritiesProps,
	isCreateOrUpdateLivechatSlaProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';

import { findSLA } from './lib/sla';
import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { LivechatEnterprise } from '../../../lib/omnichannel/LivechatEnterprise';

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const slaResponseSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		name: { type: 'string' },
		description: { type: 'string', nullable: true },
		dueTimeInMinutes: { type: 'number' },
		_updatedAt: { type: 'string' },
	},
	required: ['_id', 'name', 'dueTimeInMinutes', '_updatedAt'],
	additionalProperties: false,
};

const savedSlaResponseSchema = ajv.compile<{ sla: Omit<IOmnichannelServiceLevelAgreements, '_updatedAt'> }>({
	type: 'object',
	properties: {
		sla: {
			type: 'object',
			properties: {
				_id: { type: 'string' },
				name: { type: 'string' },
				description: { type: 'string', nullable: true },
				dueTimeInMinutes: { type: 'number' },
				_updatedAt: { type: 'string' },
			},
			required: ['_id', 'name', 'dueTimeInMinutes'],
			additionalProperties: false,
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['sla', 'success'],
	additionalProperties: false,
});

const livechatSlaEndpoints = API.v1
	.get(
		'livechat/sla',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['manage-livechat-sla', 'view-l-room'], operation: 'hasAny' } },
			query: isLivechatPrioritiesProps,
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<PaginatedResult<{ sla: IOmnichannelServiceLevelAgreements[] }>>({
					type: 'object',
					properties: {
						sla: { type: 'array', items: slaResponseSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['sla', 'count', 'offset', 'total', 'success'],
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
				await findSLA({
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
	.post(
		'livechat/sla',
		{
			authRequired: true,
			permissionsRequired: { POST: { permissions: ['manage-livechat-sla'], operation: 'hasAny' } },
			body: isCreateOrUpdateLivechatSlaProps,
			license: ['livechat-enterprise'],
			response: {
				200: savedSlaResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { name, description, dueTimeInMinutes } = this.bodyParams;

			const newSla = await LivechatEnterprise.saveSLA(
				null,
				{
					name,
					description,
					dueTimeInMinutes,
				},
				this.userId,
			);

			return API.v1.success({ sla: newSla });
		},
	)
	.get(
		'livechat/sla/:slaId',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['manage-livechat-sla', 'view-l-room'], operation: 'hasAny' } },
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<IOmnichannelServiceLevelAgreements>({
					...slaResponseSchema,
					properties: { ...slaResponseSchema.properties, success: { type: 'boolean', enum: [true] } },
					required: [...slaResponseSchema.required, 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const { slaId } = this.urlParams;

			const sla = await OmnichannelServiceLevelAgreements.findOneById(slaId);

			if (!sla) {
				return API.v1.notFound(`SLA with id ${slaId} not found`);
			}
			return API.v1.success(sla);
		},
	)
	.delete(
		'livechat/sla/:slaId',
		{
			authRequired: true,
			permissionsRequired: { DELETE: { permissions: ['manage-livechat-sla'], operation: 'hasAny' } },
			license: ['livechat-enterprise'],
			response: {
				200: successResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { slaId } = this.urlParams;

			await LivechatEnterprise.removeSLA(this.userId, slaId);

			return API.v1.success();
		},
	)
	.put(
		'livechat/sla/:slaId',
		{
			authRequired: true,
			permissionsRequired: { PUT: { permissions: ['manage-livechat-sla'], operation: 'hasAny' } },
			body: isCreateOrUpdateLivechatSlaProps,
			license: ['livechat-enterprise'],
			response: {
				200: savedSlaResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { name, description, dueTimeInMinutes } = this.bodyParams;
			const { slaId } = this.urlParams;

			const updatedSla = await LivechatEnterprise.saveSLA(
				slaId,
				{
					name,
					description,
					dueTimeInMinutes,
				},
				this.userId,
			);

			return API.v1.success({ sla: updatedSla });
		},
	);

type LivechatSlaEndpoints = ExtractRoutesFromAPI<typeof livechatSlaEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatSlaEndpoints {}
}
