import type { ILivechatAgent } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	isLivechatUsersManagerGETProps,
	isPOSTLivechatUsersTypeProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { findAgents, findManagers } from './lib/users';
import { hasAtLeastOnePermissionAsync, hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import { addManager, addAgent, removeAgent, removeManager } from '../../../lib/omnichannel/omni-users';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';

const emptyStringArray: string[] = [];

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const livechatUsersEndpoints = API.v1
	.get(
		'livechat/users/:type',
		{
			authRequired: true,
			query: isLivechatUsersManagerGETProps,
			response: {
				200: ajv.compile<PaginatedResult<{ users: (ILivechatAgent & { departments: string[] })[] }>>({
					type: 'object',
					properties: {
						users: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									_id: { type: 'string' },
									username: { type: 'string', nullable: true },
									name: { type: 'string', nullable: true },
									status: { type: 'string', nullable: true },
									statusLivechat: { type: 'string', nullable: true },
									emails: { type: 'array', nullable: true, items: { type: 'object' } },
									livechat: { type: 'object', nullable: true },
									departments: { type: 'array', items: { type: 'string' } },
								},
								required: ['_id', 'departments'],
								additionalProperties: false,
							},
						},
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['users', 'count', 'offset', 'total', 'success'],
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

			if (this.urlParams.type === 'agent') {
				if (!(await hasAtLeastOnePermissionAsync(this.user, ['transfer-livechat-guest', 'edit-omnichannel-contact']))) {
					return API.v1.forbidden();
				}

				const { onlyAvailable, excludeId, showIdleAgents } = this.queryParams;
				return API.v1.success(
					await findAgents({
						text,
						onlyAvailable: onlyAvailable ?? false,
						excludeId,
						showIdleAgents,
						pagination: {
							offset,
							count,
							sort,
						},
					}),
				);
			}
			if (this.urlParams.type === 'manager') {
				if (!(await hasAtLeastOnePermissionAsync(this.user, ['view-livechat-manager']))) {
					return API.v1.forbidden();
				}

				return API.v1.success(
					await findManagers({
						text,
						pagination: {
							offset,
							count,
							sort,
						},
					}),
				);
			}
			throw new Error('Invalid type');
		},
	)
	.post(
		'livechat/users/:type',
		{
			authRequired: true,
			body: isPOSTLivechatUsersTypeProps,
			response: {
				200: ajv.compile<{ user: { _id: string; username?: string } }>({
					type: 'object',
					properties: {
						user: {
							type: 'object',
							properties: { _id: { type: 'string' }, username: { type: 'string' } },
							required: ['_id'],
							additionalProperties: false,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['user', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (this.urlParams.type === 'agent') {
				if (!(await hasPermissionAsync(this.userId, 'manage-livechat-agents'))) {
					return API.v1.forbidden();
				}

				const user = await addAgent(this.bodyParams.username);
				if (user) {
					return API.v1.success({ user });
				}
			} else if (this.urlParams.type === 'manager') {
				if (!(await hasPermissionAsync(this.userId, 'manage-livechat-managers'))) {
					return API.v1.forbidden();
				}

				const user = await addManager(this.bodyParams.username);
				if (user) {
					return API.v1.success({ user });
				}
			} else {
				throw new Error('Invalid type');
			}

			return API.v1.failure();
		},
	)
	.get(
		'livechat/users/:type/:_id',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			response: {
				200: ajv.compile<{
					user: Pick<ILivechatAgent, '_id' | 'username' | 'name' | 'status' | 'statusLivechat' | 'emails' | 'livechat'> | null;
				}>({
					type: 'object',
					properties: {
						user: {
							type: 'object',
							nullable: true,
							properties: {
								_id: { type: 'string' },
								username: { type: 'string' },
								name: { type: 'string' },
								status: { type: 'string' },
								statusLivechat: { type: 'string' },
								emails: { type: 'array', items: { type: 'object' } },
								livechat: { type: 'object' },
							},
							required: ['_id'],
							additionalProperties: false,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['user', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!['agent', 'manager'].includes(this.urlParams.type)) {
				throw new Error('Invalid type');
			}
			const role = this.urlParams.type === 'agent' ? 'livechat-agent' : 'livechat-manager';

			const user = await Users.findOneByIdAndRole<
				Pick<ILivechatAgent, '_id' | 'username' | 'name' | 'status' | 'statusLivechat' | 'emails' | 'livechat'>
			>(this.urlParams._id, role, {
				projection: { _id: 1, username: 1, name: 1, status: 1, statusLivechat: 1, emails: 1, livechat: 1 },
			});

			// TODO: throw error instead of returning null
			return API.v1.success({ user });
		},
	)
	.delete(
		'livechat/users/:type/:_id',
		{
			authRequired: true,
			permissionsRequired: emptyStringArray,
			response: {
				200: successResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (this.urlParams.type === 'agent') {
				if (!(await hasPermissionAsync(this.userId, 'manage-livechat-agents'))) {
					return API.v1.forbidden();
				}

				if (await removeAgent(this.urlParams._id)) {
					return API.v1.success();
				}
			} else if (this.urlParams.type === 'manager') {
				if (!(await hasPermissionAsync(this.userId, 'manage-livechat-managers'))) {
					return API.v1.forbidden();
				}

				if (await removeManager(this.urlParams._id)) {
					return API.v1.success();
				}
			} else {
				throw new Error('Invalid type');
			}

			return API.v1.failure();
		},
	);

type LivechatUsersEndpoints = ExtractRoutesFromAPI<typeof livechatUsersEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatUsersEndpoints {}
}
