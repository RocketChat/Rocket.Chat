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
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { API } from '../api';
import { getPaginationItems } from '../lib/getPaginationItems';

type CustomUserStatusListProps = PaginatedRequest<{ name?: string; _id?: string }>;

const CustomUserStatusListSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'A JSON-encoded object that maps status fields to 1 (ascending) or -1 (descending), for example `{"name":-1}`. The default is `{"name":1}`.',
		},
		name: {
			type: 'string',
			nullable: true,
			description: 'Keeps only the statuses whose name contains this text. The match ignores case.',
		},
		_id: {
			type: 'string',
			nullable: true,
			description: 'Keeps only the status with this id.',
		},
	},
	required: [],
	additionalProperties: false,
};

const isCustomUserStatusListProps = ajvQuery.compile<CustomUserStatusListProps>(CustomUserStatusListSchema);

const customUserStatusEndpoints = API.v1.get(
	'custom-user-status.list',
	{
		authRequired: true,
		summary: 'List custom user statuses',
		description: 'Returns a page of the custom user statuses defined in the workspace, sorted by name unless `sort` is sent.',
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
		authRequired: true,
		body: isCustomUserStatusUpdateProps,
		response: {
			200: customUserStatusUpdateResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const userStatusData = {
			_id: this.bodyParams._id,
			name: this.bodyParams.name,
			statusType: this.bodyParams.statusType || '',
		};

		const customUserStatusToUpdate = await CustomUserStatus.findOneById(userStatusData._id);

		// Ensure the message exists
		if (!customUserStatusToUpdate) {
			return API.v1.failure(`No custom user status found with the id of "${userStatusData._id}".`);
		}

		await insertOrUpdateUserStatus(this.userId, userStatusData);

		const customUserStatus = await CustomUserStatus.findOneById(userStatusData._id);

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
