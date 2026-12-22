import { ClientSafeError } from '@rocket.chat/core-services';
import type { IRole } from '@rocket.chat/core-typings';
import { License } from '@rocket.chat/license';
import { Roles } from '@rocket.chat/models';
import { ajv, validateBadRequestErrorResponse, validateUnauthorizedErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../../../server/api/api';
import { hasPermissionAsync } from '../../../server/lib/authorization/hasPermission';
import { settings } from '../../../server/settings';
import { insertRoleAsync } from '../lib/roles/insertRole';
import { updateRole } from '../lib/roles/updateRole';

type RoleCreateProps = Pick<IRole, 'name'> & Partial<Pick<IRole, 'description' | 'scope' | 'mandatory2fa'>>;

const roleCreatePropsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
		},
		description: {
			type: 'string',
			nullable: true,
		},
		scope: {
			type: 'string',
			enum: ['Users', 'Subscriptions'],
			nullable: true,
		},
		mandatory2fa: {
			type: 'boolean',
			nullable: true,
		},
	},
	required: ['name'],
	additionalProperties: false,
};

export const isRoleCreateProps = ajv.compile<RoleCreateProps>(roleCreatePropsSchema);

type RoleUpdateProps = {
	roleId: IRole['_id'];
	name: IRole['name'];
} & Partial<RoleCreateProps>;

const roleUpdatePropsSchema = {
	type: 'object',
	properties: {
		roleId: {
			type: 'string',
		},
		name: {
			type: 'string',
		},
		description: {
			type: 'string',
			nullable: true,
		},
		scope: {
			type: 'string',
			enum: ['Users', 'Subscriptions'],
			nullable: true,
		},
		mandatory2fa: {
			type: 'boolean',
			nullable: true,
		},
	},
	required: ['roleId', 'name'],
	additionalProperties: false,
};

export const isRoleUpdateProps = ajv.compile<RoleUpdateProps>(roleUpdatePropsSchema);

declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'/v1/roles.create': {
			POST: (params: RoleCreateProps) => {
				role: IRole;
			};
		};
		'/v1/roles.update': {
			POST: (role: RoleUpdateProps) => {
				role: IRole;
			};
		};
	}
}

const roleResponseSchema = ajv.compile<{ role: IRole }>({
	type: 'object',
	properties: {
		role: { $ref: '#/components/schemas/IRole' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['role', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'roles.create',
	{
		summary: 'Create Role',
		tags: ['Roles'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Create a new <a href='https://docs.rocket.chat/docs/roles-in-rocketchat' target='_blank'>role</a> in the workspace. See <a href='https://docs.rocket.chat/v1/docs/custom-roles' target='_blank'>Custom Roles</a> for further information.

* You can't create new roles with the same name as existing roles. For example, it is not possible to create a new role with the name \`admin\`.
* The scope can either be \`Users\`(user level) or \`Subscriptions\`(room level).
* Permission required: \`access-permissions\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.0.0            | Moved to Enterprise plan.       |
|3.15.0            | The endpoint is no longer used to update roles.       |
|0.70.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						name: 'Test Role',
						scope: 'Users',
						description: 'Testing Role for API',
						mandatory2fa: false,
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							role: {
								_id: '646c431fa8c3a3ba32d0e1c4',
								name: 'support1',
								scope: 'Subscriptions',
								description: 'Role support tier 1',
								protected: false,
								mandatory2fa: false,
								_updatedAt: '2023-05-23T04:37:51.161Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							errorType: 'error-invalid-params',
							error: "must have required property 'name'",
						},
					},
					'Role Already Exists': {
						value: {
							success: false,
							error: 'Role name already exists [error-duplicate-role-names-not-allowed]',
							errorType: 'error-duplicate-role-names-not-allowed',
						},
					},
					'Access Permission not Allowed': {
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
		license: ['custom-roles'],
		body: isRoleCreateProps,
		response: {
			200: roleResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		if (!License.hasModule('custom-roles')) {
			throw new ClientSafeError('error-action-not-allowed', 'This is an enterprise feature');
		}

		const { userId } = this;

		if (!userId || !(await hasPermissionAsync(userId, 'access-permissions'))) {
			throw new ClientSafeError('error-action-not-allowed', 'Accessing permissions is not allowed');
		}

		const { name, scope, description, mandatory2fa } = this.bodyParams;

		if (await Roles.findOneByIdOrName(name)) {
			throw new ClientSafeError('error-duplicate-role-names-not-allowed', 'Role name already exists');
		}

		const roleData = {
			description: description || '',
			...(mandatory2fa !== undefined && { mandatory2fa }),
			name,
			scope: scope || 'Users',
			protected: false,
		};

		const options = {
			broadcastUpdate: settings.get<boolean>('UI_DisplayRoles'),
		};

		const role = await insertRoleAsync(roleData, options);

		return API.v1.success({ role });
	},
);

API.v1.post(
	'roles.update',
	{
		summary: 'Update Role',
		tags: ['Roles'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Update a role in the workspace.

Permission required: \`access-permissions\`
        
### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.0.0            | Moved to Enterprise plan.       |`,
		examples: {
			body: {
				Example: {
					value: {
						roleId: '646c431fa8c3a3ba32d0e1c4',
						name: 'Test Role',
						scope: 'Users',
						description: 'Testing Role for API',
						mandatory2fa: false,
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							role: {
								_id: '646c431fa8c3a3ba32d0e1c4',
								name: 'update role',
								scope: 'Users',
								description: 'Update Role support tier 1',
								protected: false,
								mandatory2fa: false,
								_updatedAt: '2023-05-23T05:33:33.730Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							errorType: 'error-invalid-params',
							error: "must have required property 'name'",
						},
					},
					'Access Permission not Allowed': {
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
		// No route-level `license` gate: the license middleware would reject before the handler,
		// but updating a protected role is allowed without custom-roles (handled in-action below).
		body: isRoleUpdateProps,
		response: {
			200: roleResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		if (!(await hasPermissionAsync(this.user, 'access-permissions'))) {
			throw new ClientSafeError('error-action-not-allowed', 'Accessing permissions is not allowed');
		}

		const { roleId, name, scope, description, mandatory2fa } = this.bodyParams;

		const role = await Roles.findOne(roleId);

		if (!License.hasModule('custom-roles') && !role?.protected) {
			throw new ClientSafeError('error-action-not-allowed', 'This is an enterprise feature');
		}

		const roleData = {
			description: description || '',
			...(mandatory2fa !== undefined && { mandatory2fa }),
			name,
			scope: scope || 'Users',
			protected: false,
		};

		const options = {
			broadcastUpdate: settings.get<boolean>('UI_DisplayRoles'),
		};

		const updatedRole = await updateRole(roleId, roleData, options);

		return API.v1.success({ role: updatedRole });
	},
);
