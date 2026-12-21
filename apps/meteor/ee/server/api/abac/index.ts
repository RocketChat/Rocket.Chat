import { AbacAttributeStoreExternalError, AbacContractError, AbacErrorCode, getPdpHealthErrorCode } from '@rocket.chat/abac';
import { Abac } from '@rocket.chat/core-services';
import type { AbacRoomAttributesGrant } from '@rocket.chat/core-services';
import type { IServerEvents, IUser } from '@rocket.chat/core-typings';
import { ServerEvents } from '@rocket.chat/models';
import {
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { convertSubObjectsIntoPaths } from '@rocket.chat/tools';

import { API } from '../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../server/api/lib/getPaginationItems';
import { getRoomAbacLockContext } from '../../../../server/lib/authorization/getRoomAbacLockContext';
import { hasAllPermissionAsync, hasPermissionAsync } from '../../../../server/lib/authorization/hasPermission';
import { settings } from '../../../../server/settings';
import { toCreationAttributesDenialError } from '../../lib/abac/creationAttributesDenial';
import { toAbacActor } from '../../lib/abac/toAbacActor';
import {
	GenericSuccessSchema,
	PUTAbacAttributeUpdateBodySchema,
	GETAbacAttributesQuerySchema,
	GETAbacAttributesResponseSchema,
	GETAbacAttributeByIdResponseSchema,
	POSTAbacAttributeDefinitionSchema,
	GETAbacAttributeIsInUseResponseSchema,
	POSTRoomAbacAttributesBodySchema,
	POSTSingleRoomAbacAttributeBodySchema,
	PUTRoomAbacAttributeValuesBodySchema,
	POSTAbacUsersSyncBodySchema,
	GenericErrorSchema,
	GETAbacRoomsListQueryValidator,
	GETAbacRoomsResponseValidator,
	GETAbacAuditEventsQuerySchema,
	GETAbacAuditEventsResponseSchema,
	GETAbacPdpHealthResponseSchema,
	GETAbacPdpHealthErrorResponseSchema,
	GETAbacAttributeKeysResponseSchema,
	GETAbacAssignableAttributesQuerySchema,
	GETAbacAssignableAttributesResponseSchema,
	POSTAbacMembershipPreviewBodySchema,
	POSTAbacMembershipPreviewResponseSchema,
} from './schemas';

const assertLocalAttributeStore = async (): Promise<void> => {
	if (await Abac.isExternalAttributeStore()) {
		throw new AbacAttributeStoreExternalError();
	}
};

const getRoomAttributesGrant = async (uid: IUser['_id'], rid: string): Promise<AbacRoomAttributesGrant | undefined> => {
	if (await hasAllPermissionAsync(uid, ['abac-management', 'manage-abac-admin-rooms'])) {
		return 'manage-abac-admin-rooms';
	}

	if (await hasPermissionAsync(uid, 'edit-room-abac-attributes', rid)) {
		return 'edit-room-abac-attributes';
	}

	return undefined;
};

const abacEndpoints = API.v1
	.post(
		'abac/rooms/:rid/attributes',
		{
			summary: 'Replace room ABAC attributes',
			tags: ['ABAC'],
			parameterDescriptions: {
				rid: 'ID of the room whose ABAC attributes are replaced.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Replaces the full ABAC attribute set for a room.
- Sets the complete set of ABAC attributes on the specified room by providing an attributes object that maps attribute keys to arrays of allowed values; any previously assigned attributes not included in the request are removed. Send an empty \`attributes\` object to remove every attribute from the room.
- Requires the ABAC license and the global setting \`ABAC_Enabled\` to be turned on.
- Permissions required: \`abac-management\` and \`manage-abac-admin-rooms\`, or \`edit-room-abac-attributes\` in the room. Administrators and room owners have \`edit-room-abac-attributes\` by default.
- Users who edit through \`edit-room-abac-attributes\` have extra limits. With the local Policy Decision Point and **Restrict room creators and editors to attributes they hold** on (the default), they can only add values they hold. While **Enforce ABAC across all workspace rooms** is on and attributes are required, they cannot remove a required attribute or every attribute. These errors use the ABAC error contract: the key is in both \`error\` and \`errorType\`, and \`details\` lists the refused values or keys. ABAC administrators are not subject to these limits.
- With **Restrict room creators and editors to attributes they hold** off, a room owner can add a value they do not hold. The owner then loses access to the room along with every other member who does not hold it.
- Room members without \`edit-room-abac-attributes\` and users who are not room members receive a \`403\` error.
- The change applies as soon as the request succeeds. Members who do not hold every value listed for each key are removed from the room, including the caller. To see who would lose access before saving, call \`POST /api/v1/abac/rooms.evaluateMembership\` with the room ID and the proposed attributes.
- Errors outside the ABAC error contract, such as \`error-abac-not-enabled\`, \`error-invalid-attribute-values\` and \`error-attribute-definition-not-found\`, return only \`error\`, without \`errorType\`.
- Adding attributes to a federated room or a discussion is refused for every user.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Added the \`edit-room-abac-attributes\` room permission as an alternative to the ABAC administration permissions. An empty \`attributes\` object now clears the room. Federated rooms and discussions are refused. |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-rooms\` granular permission requirement. |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							attributes: {
								department: ['it', 'sales'],
								region: ['asia', 'europa'],
							},
						},
					},
					'Clear all attributes': {
						value: {
							attributes: {},
						},
					},
				},
				response: {
					400: {
						'ABAC not enabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
							},
						},
						'Attribute definition missing': {
							value: {
								success: false,
								error: 'error-attribute-definition-not-found',
							},
						},
						'Invalid attribute values': {
							value: {
								success: false,
								error: 'error-invalid-attribute-values',
							},
						},
						'Federated room': {
							value: {
								success: false,
								error: 'error-abac-federated-room-attributes',
								errorType: 'error-abac-federated-room-attributes',
							},
						},
						'Discussion': {
							value: {
								success: false,
								error: 'error-abac-discussion-room-attributes',
								errorType: 'error-abac-discussion-room-attributes',
							},
						},
						'Value not assignable': {
							value: {
								success: false,
								error: 'error-abac-attribute-not-assignable',
								errorType: 'error-abac-attribute-not-assignable',
								details: {
									attributes: [
										{
											key: 'destination',
											values: ['Brazil'],
										},
									],
								},
							},
						},
						'Required attributes removed': {
							value: {
								success: false,
								error: 'error-abac-required-attributes-removed',
								errorType: 'error-abac-required-attributes-removed',
								details: {
									keys: ['clearance'],
								},
							},
						},
						'All attributes cleared': {
							value: {
								success: false,
								error: 'error-abac-room-attributes-cleared',
								errorType: 'error-abac-room-attributes-cleared',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action [error-unauthorized]',
							},
						},
					},
				},
			},
			authRequired: true,
			body: POSTRoomAbacAttributesBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
			license: ['abac'],
		},
		async function action() {
			const { rid } = this.urlParams;
			const { attributes } = this.bodyParams;

			const grant = await getRoomAttributesGrant(this.userId, rid);
			if (!grant) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}

			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			// This is a replace-all operation
			// IF you need fine grained, use the other endpoints for removing, editing & adding single attributes
			await Abac.setRoomAbacAttributes(rid, attributes, toAbacActor(this.user), grant);
			return API.v1.success();
		},
	)
	.delete(
		'abac/rooms/:rid/attributes',
		{
			summary: 'Delete all ABAC attributes',
			tags: ['ABAC'],
			parameterDescriptions: {
				rid: 'ID of the room whose ABAC attributes are all removed.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Clears all ABAC attributes from a room.
- Removes every ABAC attribute key and value currently assigned to the specified room, leaving it with no ABAC attributes configured.
- Requires the \`abac-management\` and \`manage-abac-admin-rooms\` permissions. This call does not require the global setting \`ABAC_Enabled\` to be on, so attributes can be cleared after disabling ABAC.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-rooms\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'Room not found': {
							value: {
								success: false,
								error: 'error-room-not-found',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid } = this.urlParams;

			// We don't need to check if ABAC is enabled to clear attributes
			// Since we're always allowing this operation
			// license check is also not required
			await Abac.setRoomAbacAttributes(rid, {}, toAbacActor(this.user), 'manage-abac-admin-rooms');
			return API.v1.success();
		},
	)
	// add an abac attribute by key
	.post(
		'abac/rooms/:rid/attributes/:key',
		{
			summary: 'Add ABAC attribute key to room',
			tags: ['ABAC'],
			parameterDescriptions: {
				key: 'Key of the ABAC attribute to add to the room.',
				rid: 'ID of the room to add the attribute to.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Adds a single ABAC attribute key to a room.
- Creates a new ABAC attribute on the specified room for the given key, assigning it the provided values array; fails if the room already has this key or if the key/values are not allowed by the global attribute definition.
- Members who do not hold the attribute are removed from the room as soon as the attribute is added, including the room owner and the administrator who made the call.
- Default rooms and team default rooms can carry attributes. New users and team members are only added automatically to the attributed rooms they qualify for.
- Requires the ABAC license, the \`abac-management\` and \`manage-abac-admin-rooms\` permissions, and the global setting \`ABAC_Enabled\` to be turned on.
- The \`edit-room-abac-attributes\` room permission does not grant access to this endpoint. Room owners who hold only that permission receive a \`403\` error. They can change a room's attributes with \`POST /api/v1/abac/rooms/:rid/attributes\`.
- Errors such as \`error-duplicate-attribute-key\`, \`error-room-not-found\` and \`error-invalid-attribute-values\` return only \`error\`, without \`errorType\` or \`details\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Federated rooms and discussions are refused with \`error-abac-federated-room-attributes\` and \`error-abac-discussion-room-attributes\`. |
| 9.0.0   | Default rooms can carry ABAC attributes. Removed the \`error-cannot-convert-default-room-to-abac\` error. |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-rooms\` granular permission requirement. |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							values: ['asia'],
						},
					},
				},
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'ABAC not enabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
							},
						},
						'Attribute definition missing': {
							value: {
								success: false,
								error: 'error-attribute-definition-not-found',
							},
						},
						'Invalid attribute values': {
							value: {
								success: false,
								error: 'error-invalid-attribute-values',
							},
						},
						'Duplicate key on a room': {
							value: {
								success: false,
								error: 'error-duplicate-attribute-key',
							},
						},
						'Federated room': {
							value: {
								success: false,
								error: 'error-abac-federated-room-attributes',
								errorType: 'error-abac-federated-room-attributes',
							},
						},
						'Discussion': {
							value: {
								success: false,
								error: 'error-abac-discussion-room-attributes',
								errorType: 'error-abac-discussion-room-attributes',
							},
						},
						'Room not found': {
							value: {
								success: false,
								error: 'error-room-not-found',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action [error-unauthorized]',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			license: ['abac'],
			body: POSTSingleRoomAbacAttributeBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid, key } = this.urlParams;
			const { values } = this.bodyParams;

			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			await Abac.addRoomAbacAttributeByKey(rid, key, values, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// edit a room attribute
	.put(
		'abac/rooms/:rid/attributes/:key',
		{
			summary: 'Set room ABAC attribute values',
			tags: ['ABAC'],
			parameterDescriptions: {
				key: 'Key of the room ABAC attribute whose values are set.',
				rid: 'ID of the room whose attribute values are set.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Sets the values of a single ABAC attribute on a room.
- Replaces the existing values for the given attribute key on the specified room with the provided values array (or creates the attribute if it does not yet exist), enforcing the global attribute definition and ABAC validation rules. Other keys on the room are not changed.
- Members who do not hold every value of the key are removed from the room as soon as the values are saved.
- Requires the ABAC license, the \`abac-management\` and \`manage-abac-admin-rooms\` permissions, and the global setting \`ABAC_Enabled\` to be turned on.
- The \`edit-room-abac-attributes\` room permission does not grant access to this endpoint. Room owners who hold only that permission receive a \`403\` error. They can change a room's attributes with \`POST /api/v1/abac/rooms/:rid/attributes\`.
- Errors such as \`error-room-not-found\` and \`error-invalid-attribute-values\` return only \`error\`, without \`errorType\` or \`details\`. An empty \`values\` array returns \`error-invalid-params\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Federated rooms and discussions are refused with \`error-abac-federated-room-attributes\` and \`error-abac-discussion-room-attributes\`. |
| 9.0.0   | Default rooms can carry ABAC attributes. Removed the \`error-cannot-convert-default-room-to-abac\` error. |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-rooms\` granular permission requirement. |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							values: ['eng', 'sales', 'hr'],
						},
					},
				},
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'Attribute definition missing': {
							value: {
								success: false,
								error: 'error-attribute-definition-not-found',
							},
						},
						'Invalid attribute values': {
							value: {
								success: false,
								error: 'error-invalid-attribute-values',
							},
						},
						'Room not found': {
							value: {
								success: false,
								error: 'error-room-not-found',
							},
						},
						'ABAC not enabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
							},
						},
						'Federated room': {
							value: {
								success: false,
								error: 'error-abac-federated-room-attributes',
								errorType: 'error-abac-federated-room-attributes',
							},
						},
						'Discussion': {
							value: {
								success: false,
								error: 'error-abac-discussion-room-attributes',
								errorType: 'error-abac-discussion-room-attributes',
							},
						},
						'Empty values array': {
							value: {
								success: false,
								error: 'must NOT have fewer than 1 items',
								errorType: 'error-invalid-params',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action [error-unauthorized]',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			body: PUTRoomAbacAttributeValuesBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
			license: ['abac'],
		},
		async function action() {
			const { rid, key } = this.urlParams;
			const { values } = this.bodyParams;

			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			await Abac.replaceRoomAbacAttributeByKey(rid, key, values, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// delete a room attribute
	.delete(
		'abac/rooms/:rid/attributes/:key',
		{
			summary: 'Delete room ABAC attribute key',
			tags: ['ABAC'],
			parameterDescriptions: {
				key: 'Key of the ABAC attribute to remove from the room.',
				rid: 'ID of the room to remove the attribute from.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Removes a single ABAC attribute key from a room.
- Deletes the specified attribute key and all its values from the room's ABAC configuration, leaving other attributes unchanged.
- Requires the \`abac-management\` and \`manage-abac-admin-rooms\` permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-rooms\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'Room not found': {
							value: {
								success: false,
								error: 'error-room-not-found',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid, key } = this.urlParams;

			await Abac.removeRoomAbacAttribute(rid, key, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// attribute endpoints
	// list attributes
	.get(
		'abac/attributes',
		{
			summary: 'List ABAC attribute definitions',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Lists all ABAC attribute definitions.
- Returns a paginated list of attribute definitions (key and allowed values).
- Supports optional filtering by attribute key or value, and pagination via offset and count query parameters.
- Requires the \`abac-management\` and \`manage-abac-admin-room-attributes\` permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-room-attributes\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
								attributes: [
									{
										_id: '69778264070f6083845051e6',
										key: 'departmentNumber',
										values: ['department'],
									},
									{
										_id: '697ca091070f60838450580d',
										key: 'my_department',
										values: ['eng', 'sales', 'hr', 'it'],
									},
								],
								offset: 0,
								count: 25,
								total: 5,
							},
						},
					},
					400: {
						'Invalid query': {
							value: {
								success: false,
								error: 'error-invalid-query-parameters',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				offset: 'Pagination offset (default: 0)',
				count: 'Number of items per page (default: 25)',
				key: 'Filter attribute definitions by key (case-insensitive match)',
				values: 'Filter attribute definitions by values (case-insensitive match)',
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			query: GETAbacAttributesQuerySchema,
			response: {
				200: GETAbacAttributesResponseSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { key, values } = this.queryParams;

			return API.v1.success(
				await Abac.listAbacAttributes(
					{
						key,
						values,
						offset,
						count,
					},
					toAbacActor(this.user),
				),
			);
		},
	)

	.post(
		'abac/users/sync',
		{
			summary: 'Sync users ABAC attributes from LDAP',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Syncs ABAC attributes for specified users from LDAP.
- Refreshes user ABAC attributes by reading current data from LDAP and applying the configured LDAP → ABAC attribute mapping.
- Users can be identified by usernames, ids, emails, or ldapIds.
- Requires the LDAP Enterprise and ABAC licenses, the \`abac-management\` and \`manage-abac-admin-room-attributes\` permissions, and the global setting \`ABAC_Enabled\` to be turned on.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-room-attributes\` granular permission requirement. |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							usernames: ['alice'],
							ids: ['userId1'],
							emails: ['bob@example.com'],
							ldapIds: ['ldapId123'],
						},
					},
				},
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'ABAC disabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
							},
						},
						'Invalid body (schema validation)': {
							value: {
								success: false,
								error: 'error-invalid-body-params',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			license: ['abac'],
			body: POSTAbacUsersSyncBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			const { usernames, ids, emails, ldapIds } = this.bodyParams;

			await Abac.reevaluateUsers({ usernames, ids, emails, ldapIds });

			return API.v1.success();
		},
	)
	.post(
		'abac/attributes',
		{
			summary: 'Create ABAC attribute definition',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Creates a new ABAC attribute definition.
- Registers a global ABAC attribute by specifying its key and the list of allowed values, making it available for use on rooms and users.
- Requires the ABAC license, the \`abac-management\` and \`manage-abac-admin-room-attributes\` permissions, and the global setting \`ABAC_Enabled\` to be turned on.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-room-attributes\` granular permission requirement. |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							key: 'my_department',
							values: ['eng', 'sales', 'hr', 'it'],
						},
					},
				},
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'ABAC disabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
							},
						},
						'Invalid attribute values': {
							value: {
								success: false,
								error: 'error-invalid-attribute-values',
							},
						},
						'Invalid attribute key': {
							value: {
								success: false,
								error: 'error-invalid-attribute-key',
							},
						},
						'Duplicate attribute key': {
							value: {
								success: false,
								error: 'error-duplicate-attribute-key',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			license: ['abac'],
			body: POSTAbacAttributeDefinitionSchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			await assertLocalAttributeStore();

			await Abac.addAbacAttribute(this.bodyParams, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// update attribute definition (key and/or values)
	.put(
		'abac/attributes/:_id',
		{
			summary: 'Update ABAC attribute definition',
			tags: ['ABAC'],
			parameterDescriptions: {
				_id: 'ID of the ABAC attribute definition to update.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Updates an existing ABAC attribute definition.
- Modifies the attribute identified by \`_id\`, allowing you to rename its key, change its list of allowed values, or both, subject to in-use and validation checks.
- Requires the ABAC license, the \`abac-management\` and \`manage-abac-admin-room-attributes\` permissions, and the global setting \`ABAC_Enabled\` to be turned on.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-room-attributes\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'ABAC disabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
							},
						},
						'Attribute not found': {
							value: {
								success: false,
								error: 'error-attribute-not-found',
							},
						},
						'Attribute in use (cannot rename key / cannot remove used values)': {
							value: {
								success: false,
								error: 'error-attribute-in-use',
							},
						},
						'Invalid values (e.g. empty values)': {
							value: {
								success: false,
								error: 'error-invalid-attribute-values',
							},
						},
						'Duplicate attribute key (renaming to an existing key)': {
							value: {
								success: false,
								error: 'error-duplicate-attribute-key',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			license: ['abac'],
			body: PUTAbacAttributeUpdateBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id } = this.urlParams;
			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			await assertLocalAttributeStore();

			await Abac.updateAbacAttributeById(_id, this.bodyParams, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// get single attribute with usage
	.get(
		'abac/attributes/:_id',
		{
			summary: 'Get ABAC attribute definition by ID',
			tags: ['ABAC'],
			parameterDescriptions: {
				_id: 'ID of the ABAC attribute definition.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Retrieves a single ABAC attribute definition by ID.
- Returns the attribute key and its allowed values for the definition identified by \`_id\`.
- Requires the \`abac-management\` and \`manage-abac-admin-room-attributes\` permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-room-attributes\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
								key: 'my_department',
								values: ['eng', 'sales', 'hr', 'it'],
							},
						},
					},
					400: {
						'Attribute not found': {
							value: {
								success: false,
								error: 'error-attribute-not-found',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			response: {
				200: GETAbacAttributeByIdResponseSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id } = this.urlParams;

			await assertLocalAttributeStore();

			const result = await Abac.getAbacAttributeById(_id, toAbacActor(this.user));
			return API.v1.success(result);
		},
	)
	// delete attribute (only if not in use)
	.delete(
		'abac/attributes/:_id',
		{
			summary: 'Delete ABAC attribute definition by ID',
			tags: ['ABAC'],
			parameterDescriptions: {
				_id: 'ID of the ABAC attribute definition to delete.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Deletes an ABAC attribute definition by ID.
- Removes the attribute definition identified by \`_id\`. The delete fails if the attribute is currently in use, for example assigned to any room.
- Requires the \`abac-management\` and \`manage-abac-admin-room-attributes\` permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-room-attributes\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'Attribute not found': {
							value: {
								success: false,
								error: 'error-attribute-not-found',
							},
						},
						'Attribute in use': {
							value: {
								success: false,
								error: 'error-attribute-in-use',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id } = this.urlParams;

			await assertLocalAttributeStore();

			await Abac.deleteAbacAttributeById(_id, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// check if attribute is in use
	.get(
		'abac/attributes/:key/is-in-use',
		{
			summary: 'Check if ABAC attribute is in use',
			tags: ['ABAC'],
			parameterDescriptions: {
				key: 'Key of the ABAC attribute definition to check.',
			},
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Checks whether an ABAC attribute definition is currently used by any room.
- Requires the \`abac-management\` and \`manage-abac-admin-room-attributes\` permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-room-attributes\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
								inUse: true,
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			response: {
				200: GETAbacAttributeIsInUseResponseSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { key } = this.urlParams;

			await assertLocalAttributeStore();

			const inUse = await Abac.isAbacAttributeInUseByKey(key);
			return API.v1.success({ inUse });
		},
	)
	.get(
		'abac/rooms',
		{
			summary: 'List rooms with ABAC attributes',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Lists rooms with ABAC attributes.
- Returns a paginated list of rooms that have ABAC attributes configured, with optional filtering by room name, attribute key, or attribute value using the \`filter\` and \`filterType\` query parameters.
- Requires the \`abac-management\` and \`manage-abac-admin-rooms\` permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-rooms\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
								rooms: [
									{
										_id: 'ROOM_ID',
										name: 'private-room',
										t: 'p',
										abacAttributes: [
											{
												key: 'my_department',
												values: ['eng', 'sales'],
											},
										],
									},
								],
								offset: 0,
								count: 25,
								total: 1,
							},
						},
					},
					400: {
						'Invalid query': {
							value: {
								success: false,
								error: 'error-invalid-query-parameters',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				offset: 'Pagination offset (default 0)',
				count: 'Page size (default 25)',
				filter: 'Search text',
				filterType: 'One of: all, roomName, attribute, value',
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			response: {
				200: GETAbacRoomsResponseValidator,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
			query: GETAbacRoomsListQueryValidator,
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { filter, filterType } = this.queryParams;

			const result = await Abac.listAbacRooms(
				{
					offset,
					count,
					filter,
					filterType,
				},
				toAbacActor(this.user),
			);

			return API.v1.success(result);
		},
	)
	.get(
		'abac/pdp/health',
		{
			summary: 'Get PDP Health Status',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

Checks the health and availability of the configured Policy Decision Point (PDP)
for Attribute-Based Access Control (ABAC).

This endpoint is used by administrators to verify that the external PDP service
is operational and properly configured. It includes rate limiting to prevent abuse.

Permissions required: \`abac-management\` and \`manage-abac-admin-settings\`.

### Changelog
| Version | Description |
|---------|--------|
| 8.0.0   | Added |
| 8.5.0   | Added the \`manage-abac-admin-settings\` granular permission requirement. |
| 8.4.0   | Added endpoint to check external PDP health status |`,
			examples: {
				response: {
					200: {
						'PDP Healthy': {
							value: {
								available: true,
								message: 'ABAC_PDP_Health_OK',
								success: true,
							},
						},
					},
					400: {
						'PDP Unavailable': {
							value: {
								available: false,
								message: 'ABAC_PDP_Health_Not_OK',
								success: false,
							},
						},
						'Connection Error': {
							value: {
								available: false,
								message: 'Failed to connect to external PDP service',
								success: false,
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'You do not have permission to manage ABAC',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			response: {
				200: GETAbacPdpHealthResponseSchema,
				400: GETAbacPdpHealthErrorResponseSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			try {
				await Abac.getPDPHealth();
				return API.v1.success({ available: true, message: 'ABAC_PDP_Health_OK' });
			} catch (err) {
				return API.v1.failure({ available: false, message: getPdpHealthErrorCode(err) });
			}
		},
	)
	.get(
		'abac/audit',
		{
			summary: 'List ABAC audit events',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

- Lists ABAC audit events.
- Returns a paginated audit log of ABAC-related actions (attribute changes, room attribute changes/removals, ABAC actions, and membership previews), filterable by time range (\`start\`, \`end\`) and optional \`actor\`, with optional sorting.
- Membership previews are recorded only for successful new room previews from \`POST /api/v1/abac/rooms.evaluateMembership\`. Existing room previews and failed requests are not recorded.
- Requires the ABAC and Auditing licenses, the \`abac-management\` and \`view-abac-admin-audit\` permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Added the \`abac.membership.evaluated\` event, recorded by \`POST /api/v1/abac/rooms.evaluateMembership\`. |
| 8.0.0   | Added |
| 8.5.0   | Added the \`view-abac-admin-audit\` granular permission requirement. |`,
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
								events: [
									{
										_id: '6720f3c5c4d5e6f7a8b9c0f3',
										t: 'abac.membership.evaluated',
										ts: '2026-10-28T15:30:02.215Z',
										actor: {
											type: 'user',
											_id: 'aB3dE5fG7hJ9kL1mN',
											username: 'jane.doe',
											ip: '203.0.113.10',
											useragent: 'Mozilla/5.0',
										},
										data: [
											{
												key: 'reason',
												value: 'api',
											},
											{
												key: 'attributes',
												value: [
													{
														key: 'clearance',
														values: ['secret'],
													},
												],
											},
											{
												key: 'subjects',
												value: [
													{
														_id: 'pQ2rS4tU6vW8xY0zA',
														username: 'john.roe',
													},
												],
											},
										],
									},
								],
								offset: 0,
								count: 25,
								total: 1,
							},
						},
					},
					400: {
						'Invalid query': {
							value: {
								success: false,
								error: 'error-invalid-query-parameters',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'error-unauthorized',
							},
						},
					},
					403: {
						'Missing required ABAC permissions': {
							value: {
								success: false,
								error: 'error-not-authorized',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				start: 'start of time range (defaults to epoch if omitted)',
				end: 'end of time range (defaults to now if omitted)',
				actor: 'Filter by actor fields',
				offset: 'Pagination offset (default 0)',
				count: 'Page size (default 25)',
				sort: 'Sorting, typically { "ts": -1 } or { "ts": 1 }',
			},
			response: {
				200: GETAbacAuditEventsResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			query: GETAbacAuditEventsQuerySchema,
			authRequired: true,
			permissionsRequired: ['abac-management', 'view-abac-admin-audit'],
			license: ['abac', 'auditing'],
		},
		async function action() {
			const { start, end, actor } = this.queryParams;

			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();
			const _sort = { ts: sort?.ts ? sort?.ts : -1 };

			const { cursor, totalCount } = ServerEvents.findPaginated(
				{
					...(actor && convertSubObjectsIntoPaths({ actor })),
					ts: {
						$gte: start ? new Date(start) : new Date(0),
						$lte: end ? new Date(end) : new Date(),
					},
					t: {
						$in: [
							'abac.attribute.changed',
							'abac.object.attribute.changed',
							'abac.object.attributes.removed',
							'abac.action.performed',
							'abac.attribute.store.switched',
							'abac.membership.evaluated',
						],
					},
				},
				{
					sort: _sort,
					skip: offset,
					limit: count,
					allowDiskUse: true,
				},
			);

			const [events, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				events: events as (
					| IServerEvents['abac.action.performed']
					| IServerEvents['abac.attribute.changed']
					| IServerEvents['abac.object.attribute.changed']
					| IServerEvents['abac.object.attributes.removed']
					| IServerEvents['abac.attribute.store.switched']
					| IServerEvents['abac.membership.evaluated']
				)[],
				count: events.length,
				offset,
				total,
			});
		},
	)

	.get(
		'abac/attributes.listKeys',
		{
			summary: 'List ABAC Attribute Keys',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

Lists the attribute keys in the active attribute store, sorted alphabetically. Use the returned keys as the values of the **Attributes required in all ABAC rooms** setting (\`ABAC_Required_Attributes\`), which applies while **Enforce ABAC across all workspace rooms** is on.

Each item has a \`key\` and a \`label\`. Both hold the attribute key.

Permission required: \`manage-abac-admin-settings\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Added |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								data: [
									{
										key: 'clearance',
										label: 'clearance',
									},
									{
										key: 'department',
										label: 'department',
									},
								],
								success: true,
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action [error-unauthorized]',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['manage-abac-admin-settings'],
			license: ['abac'],
			response: {
				200: GETAbacAttributeKeysResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const keys = (await Abac.listAbacAttributeKeys(toAbacActor(this.user))).sort((a, b) => a.localeCompare(b));

			return API.v1.success({ data: keys.map((key) => ({ key, label: key })) });
		},
	)
	.get(
		'abac/attributes.listAssignable',
		{
			summary: 'List Assignable ABAC Attributes',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

Lists the ABAC attributes and values the caller can assign, sorted by key. ABAC must be enabled.

* Without \`rid\`, the list covers a new ABAC-managed private room or team. Permission required: \`create-abac-managed-room\`.
* With \`rid\`, the list covers the attributes of that existing room. Permissions required: \`abac-management\` and \`manage-abac-admin-rooms\`, or \`edit-room-abac-attributes\` in that room.

With the local attribute store, the list contains every attribute definition. When **Restrict room creators and editors to attributes they hold** is on, it is limited to the values the caller holds plus, with \`rid\`, the values the room already has. ABAC administrators editing an existing room and users with \`bypass-abac-store-validation\` are not limited. With an external attribute store such as Virtru, the list contains the caller's entitlements.

\`requiredKeys\` lists the attribute keys every ABAC room must carry while **Enforce ABAC across all workspace rooms** is on. It is empty otherwise.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Added |`,
			examples: {
				query: {
					rid: '64f0a1c2b3d4e5f6a7b8c9d0',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								attributes: [
									{
										key: 'clearance',
										values: ['confidential', 'secret'],
									},
									{
										key: 'department',
										values: ['engineering'],
									},
								],
								requiredKeys: ['clearance'],
								success: true,
							},
						},
					},
					400: {
						'ABAC not enabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
								errorType: 'error-abac-not-enabled',
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action [error-unauthorized]',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				rid: 'Optional. The ID of an existing room. Include it to list the attributes you can assign to that room. Omit it to list the attributes you can assign when creating a room.',
			},
			authRequired: true,
			license: ['abac'],
			query: GETAbacAssignableAttributesQuerySchema,
			response: {
				200: GETAbacAssignableAttributesResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('ABAC_Enabled')) {
				throw new AbacContractError(AbacErrorCode.NotEnabled);
			}

			const { rid } = this.queryParams;
			const { enforcementOn, requiredAttributeKeys } = getRoomAbacLockContext();
			const requiredKeys = enforcementOn ? requiredAttributeKeys : [];

			if (rid) {
				const grant = await getRoomAttributesGrant(this.userId, rid);
				if (!grant) {
					return API.v1.forbidden('User does not have the permissions required for this action');
				}

				return API.v1.success({
					attributes: await Abac.listRoomAssignableAttributes(rid, toAbacActor(this.user), grant),
					requiredKeys,
				});
			}

			if (!(await hasPermissionAsync(this.userId, 'create-abac-managed-room'))) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}

			return API.v1.success({
				attributes: await Abac.listAssignableAttributes(toAbacActor(this.user)),
				requiredKeys,
			});
		},
	)
	.post(
		'abac/rooms.evaluateMembership',
		{
			summary: 'Evaluate ABAC Room Membership',
			tags: ['ABAC'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Defense.svg" alt="Defense" style="display: block; margin: auto"></div>

Previews which users would be admitted to a private room with the given ABAC attributes, without saving anything. ABAC must be enabled. The request body takes one of two forms:

* **New room**: send \`members\` and \`attributes\` (and optionally \`excludeSelf\`) to preview who would be added when creating an ABAC-managed private room or team. The response sorts the named users into \`compliant\`, \`nonCompliant\` and \`inconclusive\`, and returns the caller's own verdict in \`creator\`. If the caller does not meet the attributes and \`excludeSelf\` is not \`true\`, the request fails with \`error-abac-creator-not-admitted\`. Permission required: \`create-abac-managed-room\`. The named users, plus the caller unless \`excludeSelf\` is \`true\`, cannot exceed the **API_User_Limit** setting.
* **Existing room**: send \`rid\` and the proposed \`attributes\` to preview which current members keep or lose access if the room's attributes change. Results are paginated with the \`after\` cursor and can be narrowed with \`filter\` and \`group\`. Each member has a \`verdict\`. On the first page, \`editor\` holds the caller's own verdict when the caller is a member. Permissions required: \`abac-management\` and \`manage-abac-admin-rooms\`, or \`edit-room-abac-attributes\` in that room. Room members without that permission and users who are not room members receive a \`403\` error.

A member is \`compliant\` only if they hold every value listed for each key. The existing room form does not accept \`count\` or \`offset\` in the body (\`error-invalid-params\`), and ignores them as query parameters.

Successful new room previews are recorded in the ABAC audit log as an \`abac.membership.evaluated\` event. Existing room previews and failed requests are not recorded. The endpoint is rate limited to 20 requests every 10 seconds, except for users with the \`abac-management\` and \`manage-abac-admin-rooms\` permissions.

ABAC errors such as \`error-abac-not-enabled\` use the ABAC error contract: the key is returned in both \`error\` and \`errorType\`, and \`details\` names the attribute or cause at fault when there is one. \`error-room-not-found\` and \`error-invalid-attribute-values\` return only \`error\`, without \`errorType\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Added |`,
			examples: {
				body: {
					'New room': {
						value: {
							members: ['jane.doe', 'john.roe'],
							attributes: {
								clearance: ['secret'],
								department: ['engineering'],
							},
							excludeSelf: false,
						},
					},
					'Existing room': {
						value: {
							rid: '64f0a1c2b3d4e5f6a7b8c9d0',
							attributes: {
								clearance: ['secret'],
							},
							group: 'loses',
						},
					},
				},
				response: {
					200: {
						'New room': {
							value: {
								compliant: [
									{
										_id: 'aB3dE5fG7hJ9kL1mN',
										username: 'jane.doe',
										name: 'Jane Doe',
									},
								],
								nonCompliant: [
									{
										_id: 'pQ2rS4tU6vW8xY0zA',
										username: 'john.roe',
										name: 'John Roe',
									},
								],
								inconclusive: [],
								creator: 'compliant',
								success: true,
							},
						},
						'Existing room': {
							value: {
								members: [
									{
										_id: 'pQ2rS4tU6vW8xY0zA',
										username: 'john.roe',
										name: 'John Roe',
										verdict: 'nonCompliant',
										roles: ['owner'],
									},
								],
								count: 1,
								checked: 12,
								total: 12,
								editor: 'compliant',
								success: true,
							},
						},
						'Existing room, all members': {
							value: {
								members: [
									{
										_id: 'aB3dE5fG7hJ9kL1mN',
										username: 'jane.doe',
										name: 'Jane Doe',
										verdict: 'compliant',
										roles: ['owner'],
									},
									{
										_id: 'pQ2rS4tU6vW8xY0zA',
										username: 'john.roe',
										name: 'John Roe',
										verdict: 'nonCompliant',
									},
								],
								checked: 2,
								total: 2,
								count: 2,
								editor: 'compliant',
								success: true,
							},
						},
					},
					400: {
						'ABAC not enabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
								errorType: 'error-abac-not-enabled',
							},
						},
						'Too many members': {
							value: {
								success: false,
								error: 'error-abac-preview-too-many-members',
								errorType: 'error-abac-preview-too-many-members',
							},
						},
						'Value not assignable': {
							value: {
								success: false,
								error: 'error-abac-attribute-not-assignable',
								errorType: 'error-abac-attribute-not-assignable',
								details: {
									cause: 'error-invalid-attribute-values',
									attributes: [
										{
											key: 'clearance',
											values: ['topsecret'],
										},
									],
								},
							},
						},
						'Creator not admitted': {
							value: {
								success: false,
								error: 'error-abac-creator-not-admitted',
								errorType: 'error-abac-creator-not-admitted',
							},
						},
						'Missing members or rid': {
							value: {
								success: false,
								error: `must have required property 'members'
 must have required property 'rid'
 must match exactly one schema in oneOf`,
								errorType: 'error-invalid-params',
							},
						},
						'Missing attributes': {
							value: {
								success: false,
								error: `must have required property 'members'
 must have required property 'attributes'
 must match exactly one schema in oneOf`,
								errorType: 'error-invalid-params',
							},
						},
						'Room not found': {
							value: {
								success: false,
								error: 'error-room-not-found',
							},
						},
						'Invalid attribute values': {
							value: {
								success: false,
								error: 'error-invalid-attribute-values',
							},
						},
						'Decision unavailable': {
							value: {
								success: false,
								error: 'error-abac-decision-unavailable',
								errorType: 'error-abac-decision-unavailable',
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action [error-unauthorized]',
							},
						},
					},
				},
			},
			authRequired: true,
			license: ['abac'],
			rateLimiterOptions: {
				numRequestsAllowed: 20,
				intervalTimeInMS: 10000,
				bypassPermissions: ['abac-management', 'manage-abac-admin-rooms'],
			},
			body: POSTAbacMembershipPreviewBodySchema,
			response: {
				200: POSTAbacMembershipPreviewResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('ABAC_Enabled')) {
				throw new AbacContractError(AbacErrorCode.NotEnabled);
			}

			if ('rid' in this.bodyParams) {
				const { rid, attributes, filter, after, group } = this.bodyParams;
				const grant = await getRoomAttributesGrant(this.userId, rid);
				if (!grant) {
					return API.v1.forbidden('User does not have the permissions required for this action');
				}

				return API.v1.success(await Abac.previewRoomMembers(rid, attributes, toAbacActor(this.user), { filter, after, group }, grant));
			}

			if (!(await hasPermissionAsync(this.userId, 'create-abac-managed-room'))) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}

			const { members, attributes, excludeSelf = false } = this.bodyParams;
			const named = members.filter((username) => username !== this.user.username).length;
			if (named + (excludeSelf ? 0 : 1) > settings.get<number>('API_User_Limit')) {
				throw new AbacContractError(AbacErrorCode.PreviewTooManyMembers);
			}

			const result = await Abac.previewCreationMembers(members, attributes, toAbacActor(this.user), { creatorJoins: !excludeSelf });
			if (!result.allowed) {
				throw toCreationAttributesDenialError(result);
			}

			return API.v1.success(result.preview);
		},
	);

export type AbacEndpoints = ExtractRoutesFromAPI<typeof abacEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends AbacEndpoints {}
}
