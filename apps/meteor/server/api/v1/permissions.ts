import { ClientSafeError } from '@rocket.chat/core-services';
import type { IPermission } from '@rocket.chat/core-typings';
import { Permissions, Roles } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	validateUnauthorizedErrorResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
} from '@rocket.chat/rest-typings';

import { addPermissionToRoleMethod, removeRoleFromPermissionMethod } from '../../lib/authorization/permissionRole';
import { permissionsGetMethod } from '../../lib/authorization/streamer/permissions';
import { notifyOnPermissionChangedById } from '../../lib/notifyListener';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';

type PermissionsListAllProps = {
	updatedSince?: string;
};

type PermissionsUpdateProps = {
	permissions: { _id: string; roles: string[] }[];
};

const permissionListAllSchema = {
	type: 'object',
	properties: {
		updatedSince: {
			type: 'string',
			nullable: true,
		},
	},
	required: [],
	additionalProperties: false,
};

const permissionUpdatePropsSchema = {
	type: 'object',
	properties: {
		permissions: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					roles: {
						type: 'array',
						items: { type: 'string' },
						uniqueItems: true,
					},
				},
				additionalProperties: false,
				required: ['_id', 'roles'],
			},
		},
	},
	required: ['permissions'],
	additionalProperties: false,
};

const isPermissionsListAll = ajvQuery.compile<PermissionsListAllProps>(permissionListAllSchema);

const isBodyParamsValidPermissionUpdate = ajv.compile<PermissionsUpdateProps>(permissionUpdatePropsSchema);

type PermissionRolePayload = { permissionId: string; role: string };

const isPermissionRolePayload = ajv.compile<PermissionRolePayload>({
	type: 'object',
	properties: {
		permissionId: { type: 'string', minLength: 1 },
		role: { type: 'string', minLength: 1 },
	},
	required: ['permissionId', 'role'],
	additionalProperties: false,
});

const voidPermissionResponse = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const permissionsEndpoints = API.v1
	.get(
		'permissions.listAll',
		{
			summary: 'List All Permissions',
			tags: ['Permissions'],
			description: `Returns the list of <a href='https://docs.rocket.chat/docs/permissions' target='_blank'>permissions</a> from the workspace.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.73.0            | Added       |`,
			examples: {
				query: {
					updatedSince: '2017-11-25T15:08:17.248Z',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								update: [
									{
										_id: 'access-permissions',
										_updatedAt: '2018-11-28T11:55:49.106Z',
										roles: ['admin'],
									},
									{
										_id: 'add-oauth-service',
										_updatedAt: '2018-11-28T12:59:51.974Z',
										roles: ['admin', 'user'],
									},
								],
								remove: [],
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				updatedSince: `Date as ISO string. If you include this parameter, the \`update\` and
\`remove\` fields in the response will contain only those permissions
updated and removed since this date and time.`,
			},
			authRequired: true,
			query: isPermissionsListAll,
			response: {
				200: ajv.compile<{
					update: IPermission[];
					remove: IPermission[];
				}>({
					type: 'object',
					properties: {
						update: {
							type: 'array',
							items: { $ref: '#/components/schemas/IPermission' },
						},
						remove: {
							type: 'array',
							items: { $ref: '#/components/schemas/IPermission' },
						},
						success: {
							type: 'boolean',
							enum: [true],
							description: 'Indicates if the request was successful.',
						},
					},
					required: ['update', 'remove', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { updatedSince } = this.queryParams;

			let updatedSinceDate: Date | undefined;
			if (updatedSince) {
				if (isNaN(Date.parse(updatedSince))) {
					throw new ClientSafeError('error-roomId-param-invalid', 'The "updatedSince" query parameter must be a valid date.');
				}
				updatedSinceDate = new Date(updatedSince);
			}

			const result = (await permissionsGetMethod(updatedSinceDate)) as {
				update: IPermission[];
				remove: IPermission[];
			};

			if (Array.isArray(result)) {
				return API.v1.success({
					update: result,
					remove: [],
				});
			}

			return API.v1.success(result);
		},
	)
	.post(
		'permissions.update',
		{
			summary: 'Update Permissions',
			tags: ['Permissions'],
			description: `Update the <a href='https://docs.rocket.chat/docs/permissions' target='_blank'>permissions</a> on the workspace.
Permission required: \`access-permissions\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.66.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							permissions: [
								{
									_id: 'access-permissions',
									roles: ['admin'],
								},
							],
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								permissions: [
									{
										_id: 'access-permissions',
										roles: ['admin'],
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
								error: 'Invalid body params',
								errorType: 'error-invalid-body-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'Editing permissions is not allowed',
								errorType: 'error-edit-permissions-not-allowed',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['access-permissions'],
			body: isBodyParamsValidPermissionUpdate,
			response: {
				200: ajv.compile<{
					permissions: IPermission[];
				}>({
					type: 'object',
					properties: {
						permissions: {
							type: 'array',
							items: { $ref: '#/components/schemas/IPermission' },
						},
						success: {
							type: 'boolean',
							enum: [true],
							description: 'Indicates if the request was successful.',
						},
					},
					required: ['permissions', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { bodyParams } = this;

			if (!isBodyParamsValidPermissionUpdate(bodyParams)) {
				return API.v1.failure('Invalid body params', 'error-invalid-body-params');
			}

			const permissionKeys = bodyParams.permissions.map(({ _id }) => _id);
			const permissionsCount = await Permissions.countDocuments({ _id: { $in: permissionKeys } });

			if (permissionsCount !== bodyParams.permissions.length) {
				return API.v1.failure('Invalid permission', 'error-invalid-permission');
			}

			const roleKeys = [...new Set(bodyParams.permissions.flatMap((p) => p.roles))];

			const rolesCount = await Roles.countDocuments({ _id: { $in: roleKeys } });

			if (rolesCount !== roleKeys.length) {
				return API.v1.failure('Invalid role', 'error-invalid-role');
			}

			for (const permission of bodyParams.permissions) {
				await Permissions.setRoles(permission._id, permission.roles);
				void notifyOnPermissionChangedById(permission._id);
			}

			const result = (await permissionsGetMethod()) as IPermission[];

			return API.v1.success({
				permissions: result,
			});
		},
	)
	.post(
		'permissions.addRole',
		{
			summary: 'Add Permission to a Role',
			tags: ['Permissions'],
			description: `Grant a <a href='https://docs.rocket.chat/docs/permissions' target='_blank'>permission</a> to a role. 

Permission required: \`access-permissions\`. 

To modify a setting-level permission, the \`access-setting-permissions\` permission is also required.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | The \`403\` response returns \`errorType: error-forbidden\`.       |
|8.7.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							permissionId: 'create-team-channel',
							role: 'user',
						},
					},
				},
				response: {
					400: {
						'Invalid Parameters': {
							value: {
								success: false,
								error: "must have required property 'role'",
								errorType: 'error-invalid-params',
							},
						},
						'Permission does not exist': {
							value: {
								success: false,
								error: 'Permission does not exist [error-invalid-permission]',
								errorType: 'error-invalid-permission',
								details: {
									method: 'authorization:addPermissionToRole',
									action: 'Adding_permission',
								},
							},
						},
						'Invalid Role': {
							value: {
								success: false,
								error: 'Role does not exist [error-invalid-role]',
								errorType: 'error-invalid-role',
								details: {
									method: 'authorization:addPermissionToRole',
									action: 'Adding_permission',
								},
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['access-permissions'],
			body: isPermissionRolePayload,
			response: {
				200: voidPermissionResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { permissionId, role } = this.bodyParams;
			await addPermissionToRoleMethod(this.userId, permissionId, role);
			return API.v1.success();
		},
	)
	.post(
		'permissions.removeRole',
		{
			summary: 'Remove Role from Permission',
			tags: ['Permissions'],
			description: `Revoke a <a href='https://docs.rocket.chat/docs/permissions' target='_blank'>permission</a> from a role. 

Permission required: \`access-permissions\`. 

To modify a setting-level permission, the \`access-setting-permissions\` permission is also required.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | The \`403\` response returns \`errorType: error-forbidden\`.       |
|8.7.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							permissionId: 'create-team-channel',
							role: 'user',
						},
					},
				},
				response: {
					400: {
						'Invalid Parameters': {
							value: {
								success: false,
								error: "must have required property 'role'",
								errorType: 'error-invalid-params',
							},
						},
						'Permission not found': {
							value: {
								success: false,
								error: 'Permission not found [error-permission-not-found]',
								errorType: 'error-permission-not-found',
								details: {
									method: 'authorization:removeRoleFromPermission',
								},
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['access-permissions'],
			body: isPermissionRolePayload,
			response: {
				200: voidPermissionResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { permissionId, role } = this.bodyParams;
			await removeRoleFromPermissionMethod(this.userId, permissionId, role);
			return API.v1.success();
		},
	);

export type PermissionsEndpoints = ExtractRoutesFromAPI<typeof permissionsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends PermissionsEndpoints {}
}
