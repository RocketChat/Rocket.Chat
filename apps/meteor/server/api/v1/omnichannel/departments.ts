import type { ILivechatDepartment, ILivechatDepartmentAgents } from '@rocket.chat/core-typings';
import { LivechatDepartment, LivechatDepartmentAgents } from '@rocket.chat/models';
import { isDepartmentCreationAvailable } from '@rocket.chat/omni-core';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	isGETLivechatDepartmentProps,
	isLivechatDepartmentDepartmentIdAgentsGETProps,
	isLivechatDepartmentDepartmentIdAgentsPOSTProps,
	isPOSTLivechatDepartmentProps,
	isPUTLivechatDepartmentProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import {
	saveDepartment,
	archiveDepartment,
	unarchiveDepartment,
	saveDepartmentAgents,
	removeDepartment,
} from '../../../lib/omnichannel/departmentsLib';
import { settings } from '../../../settings';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import {
	findDepartments,
	findDepartmentById,
	findDepartmentsToAutocomplete,
	findDepartmentsBetweenIds,
	findDepartmentAgents,
	findArchivedDepartments,
} from './lib/departments';

const departmentSchema = { type: 'object' } as const;

const departmentAgentSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		agentId: { type: 'string' },
		username: { type: 'string' },
		departmentId: { type: 'string' },
		departmentEnabled: { type: 'boolean' },
		count: { type: 'number' },
		order: { type: 'number' },
		_updatedAt: { type: 'string' },
	},
	required: ['_id', 'agentId', 'username', 'departmentId'],
} as const;

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const departmentsListResponseSchema = ajv.compile<PaginatedResult<{ departments: ILivechatDepartment[] }>>({
	type: 'object',
	properties: {
		departments: { type: 'array', items: departmentSchema },
		count: { type: 'number' },
		offset: { type: 'number' },
		total: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['departments', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const departmentWithAgentsResponseSchema = ajv.compile<{ department: ILivechatDepartment; agents: ILivechatDepartmentAgents[] }>({
	type: 'object',
	properties: {
		department: departmentSchema,
		agents: { type: 'array', items: departmentAgentSchema },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['department', 'agents', 'success'],
	additionalProperties: false,
});

const departmentByIdResponseSchema = ajv.compile<{ department: ILivechatDepartment | null; agents?: ILivechatDepartmentAgents[] }>({
	type: 'object',
	properties: {
		department: { type: 'object', nullable: true },
		agents: { type: 'array', items: departmentAgentSchema },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['department', 'success'],
	additionalProperties: false,
});

const updatedDepartmentResponseSchema = ajv.compile<{ department: ILivechatDepartment | null; agents: ILivechatDepartmentAgents[] }>({
	type: 'object',
	properties: {
		department: { type: 'object', nullable: true },
		agents: { type: 'array', items: departmentAgentSchema },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['department', 'agents', 'success'],
	additionalProperties: false,
});

const departmentCreationAvailableResponseSchema = ajv.compile<{ isDepartmentCreationAvailable: boolean }>({
	type: 'object',
	properties: {
		isDepartmentCreationAvailable: { type: 'boolean' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['isDepartmentCreationAvailable', 'success'],
	additionalProperties: false,
});

const departmentAutocompleteResponseSchema = ajv.compile<{ items: Pick<ILivechatDepartment, '_id' | 'name'>[] }>({
	type: 'object',
	properties: {
		items: {
			type: 'array',
			items: {
				type: 'object',
				properties: { _id: { type: 'string' }, name: { type: 'string' } },
				required: ['_id', 'name'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['items', 'success'],
	additionalProperties: false,
});

const departmentAgentsResponseSchema = ajv.compile<PaginatedResult<{ agents: ILivechatDepartmentAgents[] }>>({
	type: 'object',
	properties: {
		agents: { type: 'array', items: departmentAgentSchema },
		count: { type: 'number' },
		offset: { type: 'number' },
		total: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['agents', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const departmentListByIdsResponseSchema = ajv.compile<{ departments: ILivechatDepartment[] }>({
	type: 'object',
	properties: {
		departments: { type: 'array', items: departmentSchema },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['departments', 'success'],
	additionalProperties: false,
});

type LivechatDepartmentAutocompleteQuery = { selector?: string; onlyMyDepartments?: string; showArchived?: string };

// The route never validated its query; the schema only types it.
const isLivechatDepartmentAutocompleteQuery = ajvQuery.compile<LivechatDepartmentAutocompleteQuery>({
	type: 'object',
	additionalProperties: true,
});

type LivechatDepartmentListByIdsQuery = { ids?: string | string[] };

// The route never validated its query; the schema only types it.
const isLivechatDepartmentListByIdsQuery = ajvQuery.compile<LivechatDepartmentListByIdsQuery>({
	type: 'object',
	additionalProperties: true,
});

// The route never validated its query; the schema only types it.
const isLivechatDepartmentIdQuery = ajvQuery.compile<{ onlyMyDepartments?: string; includeAgents?: string }>({
	type: 'object',
	additionalProperties: true,
});

const errorResponses = {
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
};

const livechatDepartmentsEndpoints = API.v1
	.get(
		'livechat/department',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'view-l-room'], operation: 'hasAny' } },
			query: isGETLivechatDepartmentProps,
			response: {
				200: departmentsListResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const { text, enabled, onlyMyDepartments, excludeDepartmentId, showArchived } = this.queryParams;

			const { departments, total } = await findDepartments({
				userId: this.userId,
				text,
				enabled: enabled === 'true',
				showArchived: showArchived === 'true',
				onlyMyDepartments: onlyMyDepartments === 'true',
				excludeDepartmentId,
				pagination: {
					offset,
					count,
					// IMO, sort type shouldn't be record, but a generic of the model we're trying to sort
					// or the form { [k: keyof T]: number | string }
					sort,
				},
			});

			return API.v1.success({ departments, count: departments.length, offset, total });
		},
	)
	.post(
		'livechat/department',
		{
			authRequired: true,
			permissionsRequired: { POST: { permissions: ['manage-livechat-departments'], operation: 'hasAll' } },
			body: isPOSTLivechatDepartmentProps,
			response: {
				200: departmentWithAgentsResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const agents = this.bodyParams.agents ? { upsert: this.bodyParams.agents } : {};
			const { departmentUnit } = this.bodyParams;
			const department = await saveDepartment(this.userId, null, this.bodyParams.department, agents, departmentUnit || {});

			if (department) {
				return API.v1.success({
					department,
					agents: await LivechatDepartmentAgents.find({ departmentId: department._id }).toArray(),
				});
			}

			return API.v1.failure();
		},
	)
	.get(
		'livechat/department/isDepartmentCreationAvailable',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'manage-livechat-departments'], operation: 'hasAny' } },
			response: {
				200: departmentCreationAvailableResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const available = await isDepartmentCreationAvailable();
			return API.v1.success({ isDepartmentCreationAvailable: available });
		},
	)
	.get(
		'livechat/department/:_id',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'view-l-room'], operation: 'hasAny' } },
			query: isLivechatDepartmentIdQuery,
			response: {
				200: departmentByIdResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const { onlyMyDepartments } = this.queryParams;

			const { department, agents } = await findDepartmentById({
				userId: this.userId,
				departmentId: this.urlParams._id,
				includeAgents: this.queryParams.includeAgents === undefined ? undefined : this.queryParams.includeAgents === 'true',
				onlyMyDepartments: onlyMyDepartments === 'true',
			});

			// TODO: return 404 when department is not found
			// Currently, FE relies on the fact that this endpoint returns an empty payload
			// to show the "new" view. Returning 404 breaks it

			return API.v1.success({ department, agents });
		},
	)
	.put(
		'livechat/department/:_id',
		{
			authRequired: true,
			permissionsRequired: { PUT: { permissions: ['manage-livechat-departments', 'add-livechat-department-agents'], operation: 'hasAny' } },
			body: isPUTLivechatDepartmentProps,
			response: {
				200: updatedDepartmentResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const permissionToSave = await hasPermissionAsync(this.user, 'manage-livechat-departments');
			const permissionToAddAgents = await hasPermissionAsync(this.user, 'add-livechat-department-agents');

			const { _id } = this.urlParams;
			const { department, agents, departmentUnit } = this.bodyParams;

			if (!permissionToSave) {
				throw new Error('error-not-allowed');
			}

			const agentParam = permissionToAddAgents && agents ? { upsert: agents } : {};
			await saveDepartment(this.userId, _id, department, agentParam, departmentUnit || {});

			return API.v1.success({
				department: await LivechatDepartment.findOneById(_id),
				agents: await LivechatDepartmentAgents.findByDepartmentId(_id).toArray(),
			});
		},
	)
	.delete(
		'livechat/department/:_id',
		{
			authRequired: true,
			permissionsRequired: { DELETE: { permissions: ['manage-livechat-departments', 'remove-livechat-department'], operation: 'hasAny' } },
			response: {
				200: successResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const isRemoveEnabled = settings.get<boolean>('Omnichannel_enable_department_removal');

			if (!isRemoveEnabled) {
				return API.v1.failure('error-department-removal-disabled');
			}

			await removeDepartment(this.urlParams._id);

			return API.v1.success();
		},
	)
	.get(
		'livechat/departments/archived',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'view-l-room'], operation: 'hasAny' } },
			query: isGETLivechatDepartmentProps,
			response: {
				200: departmentsListResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const { text, onlyMyDepartments, excludeDepartmentId } = this.queryParams;

			const { departments, total } = await findArchivedDepartments({
				userId: this.userId,
				text,
				onlyMyDepartments: onlyMyDepartments === 'true',
				excludeDepartmentId,
				pagination: {
					offset,
					count,
					sort,
				},
			});

			return API.v1.success({ departments, count: departments.length, offset, total });
		},
	)
	.post(
		'livechat/department/:_id/archive',
		{
			authRequired: true,
			permissionsRequired: ['manage-livechat-departments'],
			response: {
				200: successResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			await archiveDepartment(this.urlParams._id);

			return API.v1.success();
		},
	)
	.post(
		'livechat/department/:_id/unarchive',
		{
			authRequired: true,
			permissionsRequired: ['manage-livechat-departments'],
			response: {
				200: successResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			await unarchiveDepartment(this.urlParams._id);
			return API.v1.success();
		},
	)
	.get(
		'livechat/department.autocomplete',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'view-l-room'], operation: 'hasAny' } },
			query: isLivechatDepartmentAutocompleteQuery,
			response: {
				200: departmentAutocompleteResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const { selector, onlyMyDepartments, showArchived } = this.queryParams;
			if (!selector) {
				return API.v1.failure("The 'selector' param is required");
			}

			const { term, exceptions } = JSON.parse(selector);

			return API.v1.success(
				await findDepartmentsToAutocomplete({
					uid: this.userId,
					selector: { term, exceptions },
					onlyMyDepartments: onlyMyDepartments === 'true',
					showArchived: showArchived === 'true',
				}),
			);
		},
	)
	.get(
		'livechat/department/:_id/agents',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'view-l-room'], operation: 'hasAny' } },
			query: isLivechatDepartmentDepartmentIdAgentsGETProps,
			response: {
				200: departmentAgentsResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const agents = await findDepartmentAgents({
				userId: this.userId,
				departmentId: this.urlParams._id,
				pagination: {
					offset,
					count,
					sort,
				},
			});

			return API.v1.success(agents);
		},
	)
	.post(
		'livechat/department/:_id/agents',
		{
			authRequired: true,
			permissionsRequired: {
				POST: { permissions: ['manage-livechat-departments', 'add-livechat-department-agents'], operation: 'hasAny' },
			},
			body: isLivechatDepartmentDepartmentIdAgentsPOSTProps,
			response: {
				200: successResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			await saveDepartmentAgents(this.urlParams._id, this.bodyParams);

			return API.v1.success();
		},
	)
	.get(
		'livechat/department.listByIds',
		{
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'view-l-room'], operation: 'hasAny' } },
			query: isLivechatDepartmentListByIdsQuery,
			response: {
				200: departmentListByIdsResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const { ids } = this.queryParams;
			const { fields } = await this.parseJsonQuery();
			if (!ids) {
				return API.v1.failure("The 'ids' param is required");
			}
			if (!Array.isArray(ids)) {
				return API.v1.failure("The 'ids' param must be an array");
			}

			return API.v1.success(
				await findDepartmentsBetweenIds({
					ids,
					fields,
				}),
			);
		},
	);

type LivechatDepartmentsEndpoints = ExtractRoutesFromAPI<typeof livechatDepartmentsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatDepartmentsEndpoints {}
}
