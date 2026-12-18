import { ClientSafeError } from '@rocket.chat/core-services';
import type { ICustomUserStatus } from '@rocket.chat/core-typings';
import { CustomUserStatus } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';

import { deleteCustomUserStatus } from '../../meteor-methods/users/deleteCustomUserStatus';
import { insertOrUpdateUserStatus } from '../../meteor-methods/users/insertOrUpdateUserStatus';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { getPaginationItems } from '../lib/getPaginationItems';

type CustomUserStatusListProps = PaginatedRequest<{ name?: string; _id?: string }>;

const CustomUserStatusListSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
		name: {
			type: 'string',
			nullable: true,
		},
		_id: {
			type: 'string',
			nullable: true,
		},
	},
	required: [],
	additionalProperties: false,
};

const isCustomUserStatusListProps = ajvQuery.compile<CustomUserStatusListProps>(CustomUserStatusListSchema);

const customUserStatusEndpoints = API.v1.get(
	'custom-user-status.list',
	{
		summary: 'List Custom User Status',
		tags: ['Custom User Status'],
		description: `Lists all available custom user's status.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Removed the \`query\` parameter.       |
|7.0.0           | Added \`name\` and \`_id\` query parameters for filtering.      |
|2.4.0            | Added       |`,
		examples: {
			query: {
				name: 'lunch',
				_id: '6731e2ce3b74d3c57d334d0f',
				count: 50,
				offset: 50,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							statuses: [
								{
									_id: '63f61be0b000b6b6d86704c8',
									name: 'brb',
									statusType: 'away',
									_updatedAt: '2023-02-22T13:42:56.811Z',
								},
							],
							count: 1,
							offset: 0,
							total: 1,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			name: 'Filter list by the name of the custom status.',
			_id: 'Filter list by the _id of the custom status.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: `Sort the order of custom user status in ascending (\`1\`) or descending (\`-1\`) order. The options are:
 * \`name\`: Sort by name. For example, \`sort={"name": 1}\` (default) or \`sort={"name": -1}\`.
 * \`statusType\`: Sort by status type. For example, \`sort={"statusType": 1}\` or sort=\`{"statusType": -1}\`.
 * You can also sort using both parameters. For example, \`sort={"name": 1, "statusType": -1}\`.`,
		},
		authRequired: true,
		query: isCustomUserStatusListProps,
		response: {
			200: ajv.compile<
				PaginatedResult<{
					statuses: ICustomUserStatus[];
				}>
			>({
				type: 'object',
				properties: {
					statuses: {
						type: 'array',
						items: {
							$ref: '#/components/schemas/ICustomUserStatus',
						},
					},
					...paginatedResponseProperties,
					success: {
						type: 'boolean',
						enum: [true],
						description: 'Indicates if the request was successful.',
					},
				},
				required: ['success', 'statuses', 'count', 'offset', 'total'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		const { name, _id } = this.queryParams;

		const filter = {
			...(name ? { name: { $regex: escapeRegExp(name), $options: 'i' } } : {}),
			...(_id ? { _id } : {}),
		};

		const { cursor, totalCount } = CustomUserStatus.findPaginated(filter, {
			sort: sort || { name: 1 },
			skip: offset,
			limit: count,
		});

		const [statuses, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			statuses,
			count: statuses.length,
			offset,
			total,
		});
	},
);

const isCustomUserStatusCreateProps = ajv.compile<{ name: string; statusType?: string }>({
	type: 'object',
	properties: {
		name: { type: 'string' },
		statusType: { type: 'string', nullable: true },
	},
	required: ['name'],
	additionalProperties: false,
});

const customUserStatusCreateResponseSchema = ajv.compile<{ customUserStatus: ICustomUserStatus }>({
	type: 'object',
	properties: {
		customUserStatus: { $ref: '#/components/schemas/ICustomUserStatus' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['customUserStatus', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'custom-user-status.create',
	{
		summary: 'Create Custom Status',
		tags: ['Custom User Status'],
		description: `Create a custom user status. Permission required: \`manage-user-status\`

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|2.4.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						name: 'caught up',
						statusType: 'busy',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							customUserStatus: {
								_id: '65462e97a2f73c7460e18f84',
								name: 'caught up',
								statusType: 'busy',
								_updatedAt: '2023-11-04T11:44:23.366Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Missing Name Param': {
						value: {
							success: false,
							error: 'The field Name is required [error-the-field-is-required]',
							errorType: 'error-the-field-is-required',
							details: {
								method: 'insertOrUpdateUserStatus',
								field: 'Name',
							},
						},
					},
					'Status name already in use': {
						value: {
							success: false,
							error: 'The custom user status name is already in use [Custom_User_Status_Error_Name_Already_In_Use]',
							errorType: 'Custom_User_Status_Error_Name_Already_In_Use',
							details: {
								method: 'insertOrUpdateUserStatus',
							},
						},
					},
					'Invalid Status Type': {
						value: {
							success: false,
							error: 'Offline is not a valid status type [error-input-is-not-a-valid-field]',
							errorType: 'error-input-is-not-a-valid-field',
							details: {
								method: 'insertOrUpdateUserStatus',
								input: 'Offline',
								field: 'StatusType',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCustomUserStatusCreateProps,
		response: {
			200: customUserStatusCreateResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const userStatusData = {
			name: this.bodyParams.name,
			statusType: this.bodyParams.statusType || '',
		};

		await insertOrUpdateUserStatus(this.userId, userStatusData);

		const customUserStatus = await CustomUserStatus.findOneByName(userStatusData.name);
		if (!customUserStatus) {
			throw new ClientSafeError('error-creating-custom-user-status', 'Error creating custom user status');
		}

		return API.v1.success({
			customUserStatus,
		});
	},
);

const isCustomUserStatusDeleteProps = ajv.compile<{ customUserStatusId: string }>({
	type: 'object',
	properties: {
		customUserStatusId: { type: 'string', minLength: 1 },
	},
	required: ['customUserStatusId'],
	additionalProperties: false,
});

const customUserStatusDeleteResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

API.v1.post(
	'custom-user-status.delete',
	{
		summary: 'Delete Custom User Status',
		tags: ['Custom User Status'],
		description: `Delete a custom user status. Permission required: \`manage-user-status\`

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|2.4.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						customUserStatusId: '65462e97a2f73c7460e18f84',
					},
				},
			},
			response: {
				400: {
					'User status Id is required:': {
						value: {
							success: false,
							error: 'The "customUserStatusId" params is required!',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCustomUserStatusDeleteProps,
		response: {
			200: customUserStatusDeleteResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { customUserStatusId } = this.bodyParams;

		await deleteCustomUserStatus(this.userId, customUserStatusId);

		return API.v1.success();
	},
);

const isCustomUserStatusUpdateProps = ajv.compile<{ _id: string; name: string; statusType?: string }>({
	type: 'object',
	properties: {
		_id: { type: 'string' },
		name: { type: 'string' },
		statusType: { type: 'string', nullable: true },
	},
	required: ['_id', 'name'],
	additionalProperties: false,
});

const customUserStatusUpdateResponseSchema = ajv.compile<{ customUserStatus: ICustomUserStatus }>({
	type: 'object',
	properties: {
		customUserStatus: { $ref: '#/components/schemas/ICustomUserStatus' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['customUserStatus', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'custom-user-status.update',
	{
		summary: 'Update Custom Status',
		tags: ['Custom User Status'],
		description: `Update a custom status. Permission required: \`manage-user-status\`

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|2.4.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						_id: '65462e97a2f73c7460e18f84',
						name: 'caught up again',
						statusType: 'busy',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							customUserStatus: {
								_id: '65462e97a2f73c7460e18f84',
								name: 'caught up again',
								statusType: 'busy',
								_updatedAt: '2023-11-04T11:51:28.353Z',
							},
							success: true,
						},
					},
				},
				400: {
					'User status not found': {
						value: {
							success: false,
							error: 'No custom user status found with the id of "SeZHHb77QXWRbnDh".',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCustomUserStatusUpdateProps,
		response: {
			200: customUserStatusUpdateResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { _id, name, statusType } = this.bodyParams;

		const customUserStatusToUpdate = await CustomUserStatus.findOneById(_id);

		// Ensure the custom user status exists
		if (!customUserStatusToUpdate) {
			return API.v1.failure(`No custom user status found with the id of "${_id}".`);
		}

		const userStatusData = {
			_id,
			name,
			statusType: statusType ?? undefined,
			previousName: customUserStatusToUpdate.name,
		};

		await insertOrUpdateUserStatus(this.userId, userStatusData);

		const customUserStatus = await CustomUserStatus.findOneById(_id);

		if (!customUserStatus) {
			throw new ClientSafeError('error-updating-custom-user-status', 'Error updating custom user status');
		}

		return API.v1.success({
			customUserStatus,
		});
	},
);

export type CustomUserStatusEndpoints = ExtractRoutesFromAPI<typeof customUserStatusEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends CustomUserStatusEndpoints {}
}
