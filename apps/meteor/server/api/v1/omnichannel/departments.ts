import type { ILivechatDepartment, ILivechatDepartmentAgents } from '@rocket.chat/core-typings';
import { LivechatDepartment, LivechatDepartmentAgents } from '@rocket.chat/models';
import { isDepartmentCreationAvailable } from '@rocket.chat/omni-core';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	isGETLivechatDepartmentProps,
	isLivechatDepartmentAutocompleteProps,
	isLivechatDepartmentDepartmentIdAgentsGETProps,
	isLivechatDepartmentDepartmentIdAgentsPOSTProps,
	isLivechatDepartmentIdProps,
	isPOSTLivechatDepartmentProps,
	isPUTLivechatDepartmentProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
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

const isLivechatDepartmentListByIdsQuery = ajvQuery.compile<{ ids: string[]; fields?: string }>({
	type: 'object',
	properties: {
		ids: { type: 'array', items: { type: 'string' } },
		fields: { type: 'string' },
	},
	required: ['ids'],
	additionalProperties: false,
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
			summary: 'Get List of Departments',
			tags: ['Omnichannel Departments'],
			description: `Get a list of the departments.
At least one of the following permissions is required:
* \`view-livechat-departments\`
* \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Removed the \`query\` parameter.       |
|2.2.0             | Added support to pagination    |
|0.42.0            | Added       |`,
			examples: {
				query: {
					text: 'fin',
					enabled: true,
					showArchived: true,
					onlyMyDepartments: true,
					excludeDepartmentId: '64181a0728384134ed600dcc',
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										_id: '64181a0728384134ed600dcc',
										enabled: true,
										name: 'Support',
										description: '',
										showOnRegistration: false,
										showOnOfflineForm: false,
										requestTagBeforeClosingChat: false,
										email: 'kim.jane@rocketchat.com',
										chatClosingTags: [],
										offlineMessageChannelName: 'Livestream',
										abandonedRoomsCloseCustomMessage: '',
										waitingQueueMessage: '',
										departmentsAllowedToForward: [],
										fallbackForwardDepartment: '',
										_updatedAt: '2023-10-13T13:03:58.406Z',
										numAgents: 4,
										type: 'd',
									},
									{
										_id: '649230d479f5c6e276cf4a12',
										enabled: false,
										name: 'Finance',
										description: '',
										showOnRegistration: false,
										showOnOfflineForm: false,
										requestTagBeforeClosingChat: false,
										email: 'test@gmail.com',
										chatClosingTags: [],
										offlineMessageChannelName: '',
										abandonedRoomsCloseCustomMessage: '',
										waitingQueueMessage: '',
										departmentsAllowedToForward: [],
										fallbackForwardDepartment: '',
										type: 'd',
										_updatedAt: '2023-10-13T13:03:58.426Z',
										numAgents: 3,
										businessHourId: '650dc9cfa2f73c7460e18bea',
									},
								],
								count: 2,
								offset: 0,
								total: 2,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				text: 'Filter the result with any text.',
				enabled: 'Filter the result to only show enabled departments. The value can be boolean true or false.',
				showArchived: 'You can include the archived departments in the result. The value can be boolean true or false.',
				onlyMyDepartments:
					'This parameter is for users with managers or admin roles. It only displays the departments that you are an agent of.',
				excludeDepartmentId: 'The department ID that you want to exclude from the result.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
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
				enabled: enabled !== undefined ? enabled === 'true' : undefined,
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
			summary: 'Register New Department',
			tags: ['Omnichannel Departments'],
			description: `Permission required: \`manage-livechat-departments\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.0.0           | New fields for department updated |
|0.42.0          | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							department: {
								enabled: false,
								showOnRegistration: true,
								name: 'new from api',
								email: 'john@doe.com',
								showOnOfflineForm: true,
							},
							agents: [
								{
									agentId: 'SQafHvoFPuB57NmBD',
								},
							],
							departmentUnit: {
								_id: '66f46dc59a0766c20712d698',
							},
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								department: {
									enabled: false,
									name: 'new from api',
									numAgents: 1,
									showOnRegistration: true,
									_updatedAt: '2016-12-13T17:22:19.109Z',
									_id: 'iTfLCX3qqwKgf5uqg',
								},
								agents: [
									{
										agentId: 'SQafHvoFPuB57NmBD',
										count: 0,
										order: 0,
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
								error: "must have required property 'department' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'name' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-departments'],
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
			summary: 'Check Department Creation',
			tags: ['Omnichannel Departments'],
			description: `Use this endpoint to check whether departments can be created on the workspace. Workspaces on the Premium plans have no limit to the number of departments that can be created. On Community workspaces, only one department can be created.

Any of the following permissions is required:
 * \`view-livechat-departments\`
 * \`manage-livechat-departments\``,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								isDepartmentCreationAvailable: true,
								success: true,
							},
						},
						'If a department already exists in Community workspaces': {
							value: {
								isDepartmentCreationAvailable: false,
								success: true,
							},
						},
					},
				},
			},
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
			summary: 'Get Department Information',
			tags: ['Omnichannel Departments'],
			description: `Get information about a specific department using the department ID.
At least one of the following permissions is required:
* \`view-livechat-departments\`
* \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.2.0             | Added \`includeAgents\` query parameter|
|0.42.0            | Added       |`,
			examples: {
				query: {
					includeAgents: true,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								department: {
									_id: 'iTfLCX3qqwKgf5uqg',
									enabled: false,
									name: 'new from api',
									description: 'creating a department',
									numAgents: 1,
									showOnRegistration: true,
									_updatedAt: '2016-12-13T17:22:19.109Z',
								},
								agents: [
									{
										_id: 'DDjZbhTF74n3NBuWK',
										agentId: 'SQafHvoFPuB57NmBD',
										departmentId: 'iTfLCX3qqwKgf5uqg',
										username: 'john.doe',
										count: 0,
										order: 0,
										_updatedAt: '2016-12-13T17:22:19.169Z',
									},
								],
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				onlyMyDepartments: 'Set to `true` to only return the department if it is one the caller is an agent of.',
				includeAgents:
					'If agents should be included in the result. By default, the value is true and the list of agents is returned. The agents field will only be returned if the user has the `view-livechat-departments` permission.',
				_id: 'The department ID.',
			},
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'view-l-room'], operation: 'hasAny' } },
			query: isLivechatDepartmentIdProps,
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
			summary: 'Update Department',
			tags: ['Omnichannel Departments'],
			description: `Update the details of a specific department.
Permissions required:
* \`manage-livechat-departments\`
* To add agents: \`add-livechat-department-agents\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.42.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							department: {
								enabled: true,
								name: 'new from api - live',
								showOnRegistration: true,
								email: 'test@test.com',
								showOnOfflineForm: false,
							},
							agents: [
								{
									agentId: 'SQafHvoFPuB57NmBD',
									username: 'john.doe',
								},
							],
							departmentUnit: {
								_id: '66f46dc59a0766c20712d698',
							},
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								department: {
									_id: 'iTfLCX3qqwKgf5uqg',
									enabled: true,
									name: 'new from api - live',
									description: 'update api',
									numAgents: 1,
									showOnRegistration: true,
									_updatedAt: '2016-12-13T17:30:02.643Z',
								},
								agents: [
									{
										_id: 'DDjZbhTF74n3NBuWK',
										agentId: 'SQafHvoFPuB57NmBD',
										departmentId: 'iTfLCX3qqwKgf5uqg',
										username: 'john.doe',
										count: 0,
										order: 0,
										_updatedAt: '2016-12-13T17:30:02.656Z',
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
								error: "must have required property 'department' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'name' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'The department ID.',
			},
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
			summary: 'Remove Department',
			tags: ['Omnichannel Departments'],
			description: `At least one of the following permissions is required:
* \`manage-livechat-departments\`
* \`remove-livechat-department\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.42.0            | Added       |`,
			parameterDescriptions: {
				_id: 'The department ID.',
			},
			authRequired: true,
			permissionsRequired: { DELETE: { permissions: ['manage-livechat-departments', 'remove-livechat-department'], operation: 'hasAny' } },
			response: {
				200: validateSuccessResponse,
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
			summary: 'Get Archived Departments',
			tags: ['Omnichannel Departments'],
			parameterDescriptions: {
				enabled: 'Accepted for compatibility; not used by this endpoint.',
				excludeDepartmentId: 'ID of a department to leave out of the result.',
				onlyMyDepartments: 'Set to `true` to only list departments the caller is an agent of.',
				showArchived: 'Accepted for compatibility; not used by this endpoint.',
				sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"name": 1}`.',
				text: 'Text used to filter the departments.',
			},
			description: `Get the list of archived departments in the workspace. Any of the following permissions is required: 
 * \`view-livechat-departments\`
 * \`view-l-room\``,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								departments: [
									{
										_id: '66fa9f5d6ea9eba859b650b6',
										enabled: false,
										showOnRegistration: true,
										name: 'gfyh88',
										email: 'john@doe.com',
										showOnOfflineForm: true,
										type: 'd',
										_updatedAt: '2025-03-28T11:17:22.654Z',
										abandonedRoomsCloseCustomMessage: '',
										allowReceiveForwardOffline: true,
										chatClosingTags: [],
										departmentsAllowedToForward: [],
										description: '',
										fallbackForwardDepartment: '',
										offlineMessageChannelName: '',
										requestTagBeforeClosingChat: false,
										waitingQueueMessage: '',
										numAgents: 0,
										ancestors: ['67b84af9382738a951e6f3b8'],
										parentId: '67b84af9382738a951e6f3b8',
										archived: true,
									},
									{
										_id: '66a7680360ab9acca6a57fad',
										enabled: false,
										name: 'test-dept',
										description: '',
										showOnRegistration: false,
										showOnOfflineForm: false,
										requestTagBeforeClosingChat: false,
										email: 'test-dept@example.com',
										chatClosingTags: [],
										offlineMessageChannelName: '',
										abandonedRoomsCloseCustomMessage: '',
										waitingQueueMessage: '',
										departmentsAllowedToForward: [],
										fallbackForwardDepartment: '',
										allowReceiveForwardOffline: false,
										type: 'd',
										_updatedAt: '2025-04-02T11:28:31.651Z',
										numAgents: 0,
										archived: true,
									},
								],
								count: 2,
								offset: 0,
								total: 2,
								success: true,
							},
						},
					},
				},
			},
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
			summary: 'Archive a Department',
			tags: ['Omnichannel Departments'],
			description: `Use this endpoint to archive a department. If a department is no longer needed but you want to retain it for future use, you can archive it.

Archiving a department also disables it and removes it from the list of departments. To view archived departments, use the <a href='https://docs.rocket.chat/apidocs/get-archived-departments' target='_blank'>Get Archived Departments</a> endpoint.

Permission required: \`manage-livechat-departments\``,
			examples: {
				params: {
					_id: '693fc4b0ddfe6ceaf280f7f6',
				},
				response: {
					400: {
						'Department Not Found': {
							value: {
								success: false,
								error: 'department-not-found',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'Enter the department ID that you want to archive.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-departments'],
			response: {
				200: validateSuccessResponse,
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
			summary: 'Unarchive a Department',
			tags: ['Omnichannel Departments'],
			description: `Use this endpoint to unarchive a department. The department returns to the list of departments, but it stays disabled because archiving a department also disables it. To enable the department again, use the <a href='https://docs.rocket.chat/apidocs/update-department' target='_blank'>Update Department</a> endpoint and set \`enabled\` to \`true\`.

Permission required: \`manage-livechat-departments\``,
			examples: {
				params: {
					_id: '693fc4b0ddfe6ceaf280f7f6',
				},
				response: {
					400: {
						'Department Not Found': {
							value: {
								success: false,
								error: '[department-not-found]',
								errorType: 'department-not-found',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'Enter the department ID that you want to unarchive.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-departments'],
			response: {
				200: validateSuccessResponse,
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
			summary: 'Autocomplete Department',
			tags: ['Omnichannel Departments'],
			description: `Search for departments by name.

At least one of the following permissions is required:
  * \`view-livechat-departments\`
  * \`view-l-room\`


### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`conditions\` field from the \`selector\` parameter.       |
| 8.8.0   | Deprecated the \`conditions\` field in the \`selector\` parameter. |`,
			examples: {
				query: {
					selector: '{"exceptions":["departmentId"],"term":"test"}',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								items: [
									{
										_id: '64f0c2a1b3d4e5f6a7b8c9d0',
										name: 'Sales',
									},
									{
										_id: '64f0c2a1b3d4e5f6a7b8c9d1',
										name: 'Support',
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
								error: "The 'selector' param is required",
							},
						},
					},
				},
			},
			parameterDescriptions: {
				selector: 'A JSON string containing the search `term` and an optional array of department IDs to exclude in `exceptions`.',
				onlyMyDepartments: 'Only displays the departments that you are assigned to. The value can be boolean `true` or `false`',
				showArchived: 'The result includes archived departments. The value can be Boolean `true` or `false`.',
			},
			authRequired: true,
			permissionsRequired: { GET: { permissions: ['view-livechat-departments', 'view-l-room'], operation: 'hasAny' } },
			query: isLivechatDepartmentAutocompleteProps,
			response: {
				200: departmentAutocompleteResponseSchema,
				...errorResponses,
			},
		},
		async function action() {
			const { selector, onlyMyDepartments, showArchived } = this.queryParams;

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
			summary: 'Get Agents of Department',
			tags: ['Omnichannel Departments'],
			description: `Get the agents of a specific department. At least one of the following permissions is required:
  * \`view-livechat-departments\`
  * \`view-l-room\``,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								agents: [
									{
										_id: 'SWugWdHhcTX4G2NAP',
										agentId: 'rocket.cat',
										departmentId: 'BiqbQav59HD2LzXEY',
										_updatedAt: '2021-07-14T14:58:01.013Z',
										count: 17,
										departmentEnabled: true,
										order: 0,
										username: 'rocket.cat',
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
				_id: 'The department ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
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
			summary: 'Update Agents of Department',
			tags: ['Omnichannel Departments'],
			description: `Update the agents of a specific department. At least one of the following permissions is required:
  * \`add-livechat-department-agents\`
  * \`manage-livechat-departments\``,
			examples: {
				body: {
					'Example 1': {
						value: {
							upsert: [
								{
									agentId: '6529401b024dde05d3f1cd85',
									username: 'kim',
								},
							],
							remove: [],
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'The department ID.',
			},
			authRequired: true,
			permissionsRequired: {
				POST: { permissions: ['manage-livechat-departments', 'add-livechat-department-agents'], operation: 'hasAny' },
			},
			body: isLivechatDepartmentDepartmentIdAgentsPOSTProps,
			response: {
				200: validateSuccessResponse,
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
			summary: 'Get Departments by ID',
			tags: ['Omnichannel Departments'],
			description: `Get a list of departments by department IDs. At least one of the following permissions is required:
  * \`view-livechat-departments\`
  * \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Removed the \`fields\` parameter.       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										_id: '4LCeYmCHHnQ3EDBgf',
										enabled: true,
										name: 'Chatbot Sales',
										description: '',
										showOnRegistration: false,
										showOnOfflineForm: false,
										requestTagBeforeClosingChat: false,
										email: 'chatbotSales@g.c',
										chatClosingTags: [],
										offlineMessageChannelName: '',
										abandonedRoomsCloseCustomMessage: '',
										waitingQueueMessage: '',
										departmentsAllowedToForward: '',
										_updatedAt: '2021-07-15T15:11:16.856Z',
										numAgents: 4,
										ancestors: [],
									},
									{
										_id: 'CAJioQNAvLnYWTy8i',
										enabled: true,
										name: 'Support',
										description: '',
										showOnRegistration: true,
										showOnOfflineForm: true,
										requestTagBeforeClosingChat: false,
										email: 'mary@rocket.chat',
										maxNumberSimultaneousChat: '',
										waitingQueueMessage: '',
										type: 'd',
										numAgents: 28,
										_updatedAt: '2021-07-21T23:54:35.574Z',
										ancestors: ['sriw2wmP2Zz2pPrre'],
										chatClosingTags: [],
										abandonedRoomsCloseCustomMessage: '',
										departmentsAllowedToForward: '',
										offlineMessageChannelName: '',
										visitorInactivityTimeoutInSeconds: '10',
										parentId: 'sriw2wmP2Zz2pPrre',
									},
									{
										_id: 'mHcx4rbi7htAmCCR5',
										enabled: true,
										name: 'Chatbot Support',
										description: '',
										showOnRegistration: false,
										showOnOfflineForm: false,
										requestTagBeforeClosingChat: false,
										email: 'chatbotSupport@g.c',
										chatClosingTags: [],
										offlineMessageChannelName: '',
										abandonedRoomsCloseCustomMessage: '',
										waitingQueueMessage: '',
										departmentsAllowedToForward: '',
										_updatedAt: '2021-06-28T22:10:01.371Z',
										numAgents: 3,
										ancestors: ['sriw2wmP2Zz2pPrre'],
										parentId: 'sriw2wmP2Zz2pPrre',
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
								error: "The 'ids' param is required",
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "The 'ids' param must be an array",
							},
						},
					},
				},
			},
			parameterDescriptions: {
				fields: 'Accepted for compatibility; not used by this endpoint.',
				ids: 'The department ID.',
			},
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
