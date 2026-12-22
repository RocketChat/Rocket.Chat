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
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { hasAtLeastOnePermissionAsync, hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import { addManager, addAgent, removeAgent, removeManager } from '../../../lib/omnichannel/omni-users';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { findAgents, findManagers } from './lib/users';

const emptyStringArray: string[] = [];

const livechatUsersEndpoints = API.v1
	.get(
		'livechat/users/:type',
		{
			summary: 'Get List of Agents or Managers',
			tags: ['Omnichannel Users'],
			description: `* If the \`type\` is \`manager\`, permission required: \`view-livechat-manager\`.
* If the \`type\` is \`agent\`, permission required: at least one of \`transfer-livechat-guest\` or \`edit-omnichannel-contact\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.2.0             | Added support to pagination       |
|0.42.0            | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 25,
					onlyAvailable: true,
					showIdleAgents: false,
					excludeId: 'Ahgfwk9sasYEsMjwX',
					text: true,
				},
				params: {
					type: 'agent',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								users: [
									{
										_id: 'XLzGrYF9L2miSpPHP',
										username: 'dialog.bot',
										status: 'offline',
										statusLivechat: 'not-available',
										name: 'Dialog Bot',
										emails: [
											{
												address: 'dialog.bot@test.com',
												verified: true,
											},
										],
										livechat: null,
										departments: [],
									},
									{
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'john.doe',
										status: 'offline',
										statusLivechat: 'available',
										name: 'John Doe',
										emails: [
											{
												address: 'john.doe@gmail.com',
												verified: true,
											},
										],
										livechat: {
											maxNumberSimultaneousChat: '',
										},
										departments: ['64181a0728384134ed600dcc'],
									},
									{
										_id: 'hFDuCPam7sWziWFYa',
										username: 'hookdeck.write',
										status: 'offline',
										statusLivechat: 'not-available',
										name: 'Hookdeck Write',
										emails: [
											{
												address: 'hookdeckwrite@gmail.com',
												verified: true,
											},
										],
										livechat: null,
										departments: [],
									},
									{
										_id: 'stjxrXYBWy3EcDugH',
										username: 'rocket.agent',
										status: 'offline',
										statusLivechat: 'not-available',
										name: 'Rocket Agent',
										emails: [
											{
												address: 'rocket.agent@rocket.chat',
												verified: false,
											},
										],
										livechat: {
											maxNumberSimultaneousChat: '',
										},
										departments: ['64181a0728384134ed600dcc'],
									},
								],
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
				type: 'The type of user that you want to register. The value can either be `agent` or `manager`.',
				onlyAvailable:
					'When set to `true`, it only list agents whose [livechat status](https://docs.rocket.chat/docs/omnichannel-users#edit-agent) (`statusLivechat`) is `available`.',
				showIdleAgents:
					'When set to `false`, offline agents will be excluded from the response. This filter does not apply to bots. All bot agents will be returned in the response.',
				excludeId: 'The ID of a specific agent to exclude from the list.',
				text: 'Enter the text you want to filter the search result with.',
			},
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
			summary: 'Register New Agent or Manager',
			tags: ['Omnichannel Users'],
			description: `Register a new <a href='https://docs.rocket.chat/use-rocket.chat/omnichannel/agents' target='_blank'>agent</a> or <a href='https://docs.rocket.chat/use-rocket.chat/omnichannel/managers' target='_blank'>manager</a>.
Permission required:
* If the \`type\` is \`agent\`: \`manage-livechat-agents\`.
* If the \`type\` is \`manager\`: \`manage-livechat-managers\`.

Requests without the required permission return a \`403\` response.

### Changelog
| Version      | Description |
| ------------ | ------------|
|8.9.0         | Required \`manage-livechat-agents\` for agents and \`manage-livechat-managers\` for managers. |
|0.42.0        | Added       |`,
			examples: {
				params: {
					type: 'agent',
				},
				body: {
					'Example 1': {
						value: {
							username: 'john.doe',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								user: {
									_id: 'SQafHvoFPuB57NmBD',
									username: 'john.doe',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'username' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
					403: {
						'Example 1': {
							value: {
								success: false,
								error: 'forbidden',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				type: 'The type of user that you want to register. The value can either be `agent` or `manager`.',
			},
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
			summary: 'Get Agent or Manager Information',
			tags: ['Omnichannel Users'],
			description: `Get information about a particular agent or a manager.
Permission required: \`view-livechat-manager\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.42.0            | Added       |`,
			examples: {
				params: {
					_id: 'SQafHvoFPuB57NmBD',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								user: {
									_id: 'SQafHvoFPuB57NmBD',
									username: 'john.doe',
									name: 'John Doe',
									status: 'offline',
									statusLivechat: 'available',
									emails: [
										{
											address: 'john.doe@test.com',
											verified: 'true',
										},
									],
									livechat: {
										maxNumberSimultaneousChat: '',
									},
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				type: 'The type of user. The value can either be `agent` or `manager`.',
				_id: 'The user ID.',
			},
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
			summary: 'Remove Agent or Manager',
			tags: ['Omnichannel Users'],
			description: `Remove a user as an agent or a manager.
Permission required:
* If the \`type\` is \`agent\`: \`manage-livechat-agents\`.
* If the \`type\` is \`manager\`: \`manage-livechat-managers\`.

Requests without the required permission return a \`403\` response.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.9.0             | Required \`manage-livechat-agents\` for agents and \`manage-livechat-managers\` for managers. |
|0.42.0            | Added       |`,
			examples: {
				params: {
					_id: 'SQafHvoFPuB57NmBD',
				},
				response: {
					403: {
						'Example 1': {
							value: {
								success: false,
								error: 'forbidden',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				type: 'The type of user. The value can either be `agent` or `manager`.',
				_id: 'The user ID.',
			},
			authRequired: true,
			permissionsRequired: emptyStringArray,
			response: {
				200: validateSuccessResponse,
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
