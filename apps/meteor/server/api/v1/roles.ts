import { api, Authorization, ClientSafeError } from '@rocket.chat/core-services';
import type { IRole, IUserInRole, RocketChatRecordDeleted } from '@rocket.chat/core-typings';
import { Roles, Users } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	isRoleAddUserToRoleProps,
	isRoleDeleteProps,
	isRoleRemoveUserFromRoleProps,
	isRolesGetUsersInRoleProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { getUsersInRolePaginated } from '../../lib/authorization/getUsersInRole';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { notifyOnRoleChanged } from '../../lib/notifyListener';
import { removeUserFromRolesAsync } from '../../lib/roles/removeUserFromRoles';
import { addUserToRole } from '../../meteor-methods/auth/addUserToRole';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { getPaginationItems } from '../lib/getPaginationItems';
import { getUserFromParams } from '../lib/getUserFromParams';

const rolesSyncQuerySchema = ajvQuery.compile<{ updatedSince?: string }>({
	type: 'object',
	properties: { updatedSince: { type: 'string' } },
	additionalProperties: false,
});

const rolesRoutes = API.v1
	.get(
		'roles.list',
		{
			summary: 'Get Roles',
			tags: ['Roles'],
			description: `Gets all the roles in the workspace.
### Changelog
| Version      | Description | 
| ---------------- | ------------|
|0.73.0            | Added \`mandatory2fa\` property       |
|0.70.0            | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								roles: [
									{
										_id: 'admin',
										description: 'Admin',
										mandatory2fa: false,
										protected: true,
										scope: 'Users',
									},
									{
										_id: 'moderator',
										description: 'Moderator',
										mandatory2fa: false,
										protected: true,
										scope: 'Subscriptions',
									},
									{
										_id: 'leader',
										description: 'Leader',
										mandatory2fa: false,
										protected: true,
										scope: 'Subscriptions',
									},
									{
										_id: 'owner',
										description: 'Owner',
										mandatory2fa: false,
										protected: true,
										scope: 'Subscriptions',
									},
									{
										_id: 'user',
										description: '',
										mandatory2fa: false,
										protected: true,
										scope: 'Users',
									},
									{
										_id: 'bot',
										description: '',
										mandatory2fa: false,
										protected: true,
										scope: 'Users',
									},
									{
										_id: 'guest',
										description: '',
										mandatory2fa: false,
										protected: true,
										scope: 'Users',
									},
									{
										_id: 'livechat-agent',
										name: 'livechat-agent',
										scope: 'Users',
									},
									{
										_id: 'livechat-manager',
										name: 'livechat-manager',
										scope: 'Users',
									},
									{
										_id: 'livechat-guest',
										name: 'livechat-guest',
										scope: 'Users',
									},
								],
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			response: {
				200: ajv.compile<{ roles: Omit<IRole, '_updatedAt'>[] }>({
					type: 'object',
					properties: {
						roles: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									_id: { type: 'string' },
									description: { type: 'string' },
									mandatory2fa: { type: 'boolean' },
									name: { type: 'string' },
									protected: { type: 'boolean' },
									scope: { type: 'string', enum: ['Users', 'Subscriptions'] },
								},
								required: ['_id', 'description', 'name', 'protected', 'scope'],
							},
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['roles', 'success'],
					additionalProperties: false,
				}),
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const roles = await Roles.find({}, { projection: { _updatedAt: 0 } }).toArray();

			return API.v1.success({ roles });
		},
	)
	.get(
		'roles.sync',
		{
			summary: 'Get Updated Roles',
			tags: ['Roles'],
			description: `Gets the roles in the workspace that were created, updated, or deleted after a given date. 

### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.1.0            | Added       |`,
			examples: {
				query: {
					updatedSince: '2017-11-25T15:08:17.248Z',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								roles: {
									update: [
										{
											_id: 'admin',
											scope: 'Users',
											description: 'Admin',
											mandatory2fa: false,
											name: 'admin',
											protected: true,
											_updatedAt: '2026-11-07T02:22:08.393Z',
										},
										{
											_id: 'moderator',
											scope: 'Subscriptions',
											description: 'Moderator',
											mandatory2fa: false,
											name: 'moderator',
											protected: true,
											_updatedAt: '2026-11-07T02:22:08.408Z',
										},
										{
											_id: '680fc8d0825d98f164760591',
											name: 'TOTP',
											scope: 'Users',
											description: 'TOTP',
											protected: false,
											mandatory2fa: true,
											_updatedAt: '2025-04-28T18:31:33.121Z',
										},
									],
									remove: [
										{
											_id: 'anonymous',
											__collection__: 'roles',
											_deletedAt: '2026-10-27T19:31:44.643Z',
											_updatedAt: '2026-10-03T03:00:56.098Z',
											description: '',
											mandatory2fa: false,
											name: 'anonymous',
											protected: true,
											scope: 'Users',
										},
									],
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid date': {
							value: {
								success: false,
								error: 'updatedSince must be a valid date string [error-invalid-param]',
								errorType: 'error-invalid-param',
							},
						},
						'Unknown query parameter': {
							value: {
								success: false,
								error: 'must NOT have additional properties',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				updatedSince:
					'Date as an ISO string. Roles updated at or after this date are returned in `update`, and roles deleted after this date are returned in `remove`.',
			},
			authRequired: true,
			query: rolesSyncQuerySchema,
			response: {
				200: ajv.compile<{ roles: { update: IRole[]; remove: RocketChatRecordDeleted<IRole>[] } }>({
					type: 'object',
					properties: {
						roles: {
							type: 'object',
							properties: {
								update: { type: 'array', items: { $ref: '#/components/schemas/IRole' } },
								remove: { type: 'array', items: { $ref: '#/components/schemas/IRole' } },
							},
							required: ['update', 'remove'],
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['roles', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { updatedSince } = this.queryParams;

			if (updatedSince && Number.isNaN(Date.parse(updatedSince))) {
				throw new ClientSafeError('error-invalid-param', 'updatedSince must be a valid date string');
			}

			return API.v1.success({
				roles: {
					update: await Roles.findByUpdatedDate(new Date(updatedSince || 0)).toArray(),
					remove: await Roles.trashFindDeletedAfter(new Date(updatedSince || 0)).toArray(),
				},
			});
		},
	)
	.post(
		'roles.addUserToRole',
		{
			summary: 'Assign Role to User',
			tags: ['Roles'],
			description: `Assign a role to a user. Optionally, you can set this role to a user for a specific room.

**Permissions required**:
- \`access-permissions\`: Required to modify permissions for various roles
- \`assign-admin-role\`: Permission to assign the admin role to other users

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.70.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							roleId: '6579adcf2dd9f9d9514f6',
							username: 'test.fun',
							roomId: '64adb09baa5ad4273bfc',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								role: {
									_id: 'auditor-log',
									scope: 'Users',
									description: '',
									mandatory2fa: false,
									name: 'auditor-log',
									protected: true,
									_updatedAt: '2023-07-10T23:20:56.702Z',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'username' [error-invalid-role-properties]",
								errorType: 'error-invalid-role-properties',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'The required "userId" or "username" param provided does not match any users [error-invalid-user]',
								errorType: 'error-invalid-user',
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: 'error-invalid-role-properties',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isRoleAddUserToRoleProps,
			response: {
				200: ajv.compile<{ role: IRole }>({
					type: 'object',
					properties: { role: { $ref: '#/components/schemas/IRole' }, success: { type: 'boolean', enum: [true] } },
					required: ['role', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const user = await getUserFromParams(this.bodyParams);
			const { roleId, roomId } = this.bodyParams;

			if (!roleId) {
				return API.v1.failure('error-invalid-role-properties');
			}

			const role = await Roles.findOneById(roleId);
			if (!role) {
				return API.v1.failure('error-role-not-found', 'Role not found');
			}

			if (await Authorization.hasAnyRole(user._id, [role._id], roomId)) {
				throw new ClientSafeError('error-user-already-in-role', 'User already in role');
			}

			await addUserToRole(this.userId, role._id, user.username, roomId);

			return API.v1.success({
				role,
			});
		},
	)
	.get(
		'roles.getUsersInRole',
		{
			summary: 'Get Users of a Role',
			tags: ['Roles'],
			description: `Gets the users that belong to a specific role.
**Permissions required**: 
- \`access-permissions\`: Required to modify permissions for various roles
- \`view-other-user-channels\`: Permission to view channels owned by other users. Required if the request includes a \`roomId\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.3.0            | Added       |`,
			examples: {
				query: {
					role: '653ec9873c7460e18e6f',
					roomId: 'hfiec783ifjl',
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								users: [
									{
										_id: 'voakrL3cHjYBwwRPq',
										username: 'a',
										type: 'user',
										status: 'offline',
										active: true,
										name: 'a',
									},
									{
										_id: 'N2s7KG6YkzgJfXbyn',
										username: 'b',
										type: 'user',
										status: 'offline',
										active: true,
										name: 'b',
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'Query param "role" is required [error-param-not-provided]',
								errorType: 'error-param-not-provided',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: '[error-invalid-roleId]',
								errorType: 'error-invalid-roleId',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'Accepted for compatibility; not used by this endpoint.',
				role: 'The ID of the role',
				roomId: 'The room ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			permissionsRequired: ['access-permissions'],
			query: isRolesGetUsersInRoleProps,
			response: {
				200: ajv.compile<{ users: IUserInRole[]; total: number }>({
					type: 'object',
					properties: {
						users: { type: 'array', items: { type: 'object' } },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['users', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { roomId, role } = this.queryParams;
			const { offset, count = 50 } = await getPaginationItems(this.queryParams);

			const projection = {
				name: 1,
				username: 1,
				emails: 1,
				avatarETag: 1,
				createdAt: 1,
				_updatedAt: 1,
			};

			if (!role) {
				throw new ClientSafeError('error-param-not-provided', 'Query param "role" is required');
			}
			if (roomId && !(await hasPermissionAsync(this.user, 'view-other-user-channels'))) {
				throw new ClientSafeError('error-not-allowed', 'Not allowed');
			}

			const options = { projection: { _id: 1 } };
			const roleData = await Roles.findOneById<Pick<IRole, '_id'>>(role, options);

			if (!roleData) {
				throw new ClientSafeError('error-invalid-roleId');
			}

			const { cursor, totalCount } = await getUsersInRolePaginated(roleData._id, roomId, {
				limit: count,
				sort: { username: 1 },
				skip: offset,
				projection,
			});

			const [users, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({ users, total });
		},
	)
	.post(
		'roles.delete',
		{
			summary: 'Delete Role',
			tags: ['Roles'],
			description: `Permission required: \`access-permissions\`
- Roles that have the protected value as true can't be deleted (such as: \`admin\`, \`moderator\`, \`user\` and so on).
- You cannot delete roles that are assigned to users. To do that, you must first remove this role from all the users.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.17.0            | Added       |`,
			examples: {
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The role properties are invalid. [error-invalid-role-properties]',
								errorType: 'error-invalid-role-properties',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'Accessing permissions is not allowed [error-action-not-allowed]',
								errorType: 'error-action-not-allowed',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['access-permissions'],
			body: isRoleDeleteProps,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: { success: { type: 'boolean', enum: [true] } },
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { bodyParams } = this;

			const role = await Roles.findOneByIdOrName(bodyParams.roleId);

			if (!role) {
				throw new ClientSafeError('error-invalid-roleId', 'This role does not exist');
			}

			if (role.protected) {
				throw new ClientSafeError('error-role-protected', 'Cannot delete a protected role');
			}

			if ((await Authorization.countUsersInRole(role._id)) > 0) {
				throw new ClientSafeError('error-role-in-use', "Cannot delete role because it's in use");
			}

			await Roles.removeById(role._id);

			void notifyOnRoleChanged(role, 'removed');

			return API.v1.success();
		},
	)
	.post(
		'roles.removeUserFromRole',
		{
			summary: 'Remove Role from User',
			tags: ['Roles'],
			description: 'Remove a role from a user. Permission required: `access-permissions`',
			examples: {
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The role properties are invalid. [error-invalid-role-properties]',
								errorType: 'error-invalid-role-properties',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'Accessing permissions is not allowed [error-action-not-allowed]',
								errorType: 'error-action-not-allowed',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['access-permissions'],
			body: isRoleRemoveUserFromRoleProps,
			response: {
				200: ajv.compile<{ role: IRole }>({
					type: 'object',
					properties: { role: { $ref: '#/components/schemas/IRole' }, success: { type: 'boolean', enum: [true] } },
					required: ['role', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { bodyParams } = this;

			const { roleId, username, roomId } = bodyParams;

			// A subscription-scoped role is scoped to a room. `roles.addUserToRole` names that
			// room `roomId`, so removal accepts it too, while `scope` stays supported for the
			// callers already using it.
			const scope = bodyParams.scope ?? roomId;

			if (!roleId) {
				return API.v1.failure('error-invalid-role-properties');
			}

			const user = await Users.findOneByUsername(username);

			if (!user) {
				throw new ClientSafeError('error-invalid-user', 'There is no user with this username');
			}

			const role = await Roles.findOneById(roleId);

			if (!role) {
				throw new ClientSafeError('error-invalid-roleId', 'This role does not exist');
			}

			if (!(await Authorization.hasAnyRole(user._id, [role._id], scope))) {
				throw new ClientSafeError('error-user-not-in-role', 'User is not in this role');
			}

			if (role._id === 'admin') {
				const adminCount = await Authorization.countUsersInRole('admin');
				if (adminCount === 1) {
					throw new ClientSafeError('error-admin-required', 'You need to have at least one admin');
				}
			}

			await removeUserFromRolesAsync(user._id, [role._id], scope);

			if (settings.get('UI_DisplayRoles')) {
				void api.broadcast('user.roleUpdate', {
					type: 'removed',
					_id: role._id,
					u: {
						_id: user._id,
						username: user.username,
					},
					scope,
				});
			}

			return API.v1.success({
				role,
			});
		},
	)
	.get(
		'roles.getUsersInPublicRoles',
		{
			summary: 'Get Users in Public Roles',
			tags: ['Roles'],
			description: `Use this endpoint to get the list of roles other than \`user\`, such as admin, livechat, and custom roles.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|7.10.0            | Added       |`,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								users: [
									{
										_id: 'kb2WBkjkut4YJpFQk',
										username: 'agent2',
										roles: ['livechat-agent'],
									},
									{
										_id: 'Ahgf5k9Ca4YEdMjwX',
										username: 'test.agent',
										roles: ['admin', 'livechat-agent'],
									},
								],
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			response: {
				200: ajv.compile<{
					users: {
						_id: string;
						username: string;
						roles: string[];
					}[];
				}>({
					type: 'object',
					properties: {
						users: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									_id: { type: 'string' },
									username: { type: 'string' },
									roles: { type: 'array', items: { type: 'string' } },
								},
							},
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['users', 'success'],
					additionalProperties: false,
				}),
			},
		},
		async () => {
			return API.v1.success({
				users: await Authorization.getUsersFromPublicRoles(),
			});
		},
	);

type RolesEndpoints = ExtractRoutesFromAPI<typeof rolesRoutes>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends RolesEndpoints {}
}
