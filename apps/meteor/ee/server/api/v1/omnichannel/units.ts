import type {
	ILivechatDepartment,
	ILivechatUnitMonitor,
	IOmnichannelBusinessUnit,
	OmnichannelBusinessUnitPayload,
} from '@rocket.chat/core-typings';
import {
	ajv,
	ajvQuery,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedResult, PaginatedRequest } from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { hasPermissionAsync } from '../../../../../server/lib/authorization/hasPermission';
import { findAllDepartmentsAvailable, findAllDepartmentsByUnit } from '../../../lib/omnichannel/Department';
import { LivechatEnterprise } from '../../../lib/omnichannel/LivechatEnterprise';
import { findUnits, findUnitById, findUnitMonitors, findUnitsOfUser } from './lib/units';

const isUnitPayload = ajv.compile<OmnichannelBusinessUnitPayload>({
	type: 'object',
	properties: {
		unitData: {
			type: 'object',
			properties: {
				name: { type: 'string', isNotEmpty: true },
				visibility: { type: 'string', isNotEmpty: true },
				enabled: { type: 'boolean' },
				description: { type: 'string' },
				email: { type: 'string' },
				showOnOfflineForm: { type: 'boolean' },
			},
			required: ['name', 'visibility'],
			additionalProperties: false,
		},
		unitMonitors: {
			type: 'array',
			items: {
				type: 'object',
				properties: { monitorId: { type: 'string' }, username: { type: 'string' } },
				required: ['monitorId', 'username'],
				additionalProperties: false,
			},
		},
		unitDepartments: {
			type: 'array',
			items: {
				type: 'object',
				properties: { departmentId: { type: 'string' } },
				required: ['departmentId'],
				additionalProperties: false,
			},
		},
	},
	required: ['unitData', 'unitMonitors', 'unitDepartments'],
	additionalProperties: false,
});

const isUnitsListProps = ajvQuery.compile<PaginatedRequest<{ text?: string }>>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true },
		text: { type: 'string', nullable: true },
	},
	additionalProperties: false,
});

const isUnitDepartmentsProps = ajvQuery.compile<PaginatedRequest>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
	},
	additionalProperties: false,
});

const isUnitAvailableDepartmentsProps = ajvQuery.compile<PaginatedRequest<{ text?: string; onlyMyDepartments?: 'true' | 'false' }>>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true },
		text: { type: 'string', nullable: true },
		onlyMyDepartments: { type: 'string', enum: ['true', 'false'], nullable: true },
	},
	additionalProperties: false,
});

const unitResponseProperties = {
	_id: { type: 'string' },
	name: { type: 'string' },
	visibility: { type: 'string' },
	type: { type: 'string' },
	numMonitors: { type: 'number' },
	numDepartments: { type: 'number' },
	ancestors: { type: 'array', items: { type: 'string' } },
} as const;

const unitResponseSchema = {
	type: 'object',
	properties: { ...unitResponseProperties, _updatedAt: { type: 'string' } },
	required: ['_id', 'name', 'visibility', 'type', 'numMonitors', 'numDepartments', '_updatedAt'],
	additionalProperties: false,
};

const savedUnitResponseSchema = ajv.compile<Omit<IOmnichannelBusinessUnit, '_updatedAt'>>({
	type: 'object',
	properties: { ...unitResponseProperties, _updatedAt: { type: 'string' }, success: { type: 'boolean', enum: [true] } },
	required: ['_id', 'name', 'visibility', 'type', 'numMonitors', 'numDepartments', 'success'],
	additionalProperties: false,
});

const unitDepartmentsResponseSchema = ajv.compile<PaginatedResult<{ departments: ILivechatDepartment[] }>>({
	type: 'object',
	properties: {
		departments: { type: 'array', items: { type: 'object' } },
		count: { type: 'number' },
		offset: { type: 'number' },
		total: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['departments', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const livechatUnitsEndpoints = API.v1
	.get(
		'livechat/units/:unitId/monitors',
		{
			summary: 'Get List of Unit Monitors',
			tags: ['Omnichannel Units'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Get the list of monitors associated with a specific unit.

Permission required: \`manage-livechat-units\``,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								monitors: [
									{
										_id: 'Gv8rxcv4WTEDnnGiT',
										monitorId: 'MJk4XK5QpsFWJzmSz',
										unitId: 'TGjc7wN84KxQup9cF',
										_updatedAt: '2022-11-21T11:16:01.708Z',
										username: 'jjay',
									},
									{
										_id: 'dvSh7G6WW6J5XykQw',
										monitorId: 'GdyoCfHfd3um5N9vP',
										unitId: 'TGjc7wN84KxQup9cF',
										_updatedAt: '2022-11-21T11:16:01.718Z',
										username: 'j.coel',
									},
								],
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				unitId: 'The unit ID.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-monitors'],
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<{ monitors: ILivechatUnitMonitor[] }>({
					type: 'object',
					properties: {
						monitors: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									_id: { type: 'string' },
									monitorId: { type: 'string' },
									unitId: { type: 'string' },
									username: { type: 'string' },
									_updatedAt: { type: 'string' },
								},
								required: ['_id', 'monitorId', 'unitId', 'username'],
								additionalProperties: false,
							},
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['monitors', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { unitId } = this.urlParams;

			if (!unitId) {
				return API.v1.failure('The "unitId" parameter is required');
			}
			return API.v1.success({
				monitors: await findUnitMonitors({
					unitId,
				}),
			});
		},
	)
	.get(
		'livechat/units',
		{
			summary: 'Get List of Units',
			tags: ['Omnichannel Units'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Permission required: \`manage-livechat-units\``,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								units: [
									{
										_id: 'SB3Z7uuEvd3aKPjnE',
										name: '12345',
										visibility: 'public',
										type: 'u',
										numMonitors: 3,
										numDepartments: 3,
										_updatedAt: '2022-09-15T14:55:32.338Z',
									},
									{
										_id: 'uiPBkzcau5hrWwBkG',
										name: 'C',
										visibility: 'public',
										type: 'u',
										numMonitors: 1,
										numDepartments: 3,
										_updatedAt: '2022-08-29T20:18:07.442Z',
									},
									{
										_id: 'jsNuTwygAAWFPkt8u',
										name: 'Mtest',
										visibility: 'public',
										type: 'u',
										numMonitors: 1,
										numDepartments: 1,
										_updatedAt: '2022-09-15T11:44:32.103Z',
									},
									{
										_id: 'LnM2rzbknjYSkkd5p',
										name: 'Sales Unit',
										visibility: 'public',
										type: 'u',
										numMonitors: 1,
										numDepartments: 2,
										_updatedAt: '2022-09-15T11:44:15.721Z',
									},
									{
										_id: 'y6TXZeTzn4mAxDhL2',
										name: 'TestDept1',
										visibility: 'public',
										type: 'u',
										numMonitors: 4,
										numDepartments: 1,
										_updatedAt: '2022-08-30T09:55:19.240Z',
									},
									{
										_id: 'xiAnkznAh4RSJ8DQT',
										name: 'abc',
										visibility: 'public',
										type: 'u',
										numMonitors: 1,
										numDepartments: 3,
										_updatedAt: '2023-01-03T10:19:58.219Z',
									},
									{
										_id: 'TGjc7wN84KxQup9cF',
										name: 'business unit test',
										visibility: 'public',
										type: 'u',
										numMonitors: 3,
										numDepartments: 1,
										_updatedAt: '2022-11-21T11:16:01.698Z',
									},
								],
								count: 7,
								offset: 0,
								total: 7,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				text: 'Enter some text to filter the results.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			license: ['livechat-enterprise'],
			query: isUnitsListProps,
			response: {
				200: ajv.compile<PaginatedResult<{ units: IOmnichannelBusinessUnit[] }>>({
					type: 'object',
					properties: {
						units: { type: 'array', items: unitResponseSchema },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['units', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const params = this.queryParams;
			const { offset, count } = await getPaginationItems(params);
			const { sort } = await this.parseJsonQuery();
			const { text } = this.queryParams;

			if (!(await hasPermissionAsync(this.user, 'manage-livechat-units'))) {
				return API.v1.success(await findUnitsOfUser({ text, userId: this.userId, pagination: { offset, count, sort } }));
			}

			return API.v1.success(
				await findUnits({
					text,
					pagination: {
						offset,
						count,
						sort,
					},
				}),
			);
		},
	)
	.post(
		'livechat/units',
		{
			summary: 'Create Unit',
			tags: ['Omnichannel Units'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Create a <a href='https://docs.rocket.chat/docs/units' target='_blank'>unit</a> to group departments. Permission required: \`manage-livechat-units\`
### Changelog
| Version      | Description |
| ------------ | ------------|
|9.1.0         | Unknown top-level and \`unitData\` fields return \`400\`. Validation error messages changed. |
|4.2.0         | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							unitData: {
								name: 'unitxx2',
								visibility: 'public',
							},
							unitMonitors: [
								{
									monitorId: 'GT67Tv6x5p5y5xZWN',
									username: 'testerio',
								},
							],
							unitDepartments: [
								{
									departmentId: 'CgM4vfNNtj8t4QEMd',
								},
							],
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								name: 'unitxx2',
								visibility: 'public',
								type: 'u',
								numMonitors: 1,
								numDepartments: 1,
								_updatedAt: '2021-12-06T14:30:27.744Z',
								_id: 'o5zNtKy7BcTMgyXtm',
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'unitData' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'must NOT have additional properties [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-units'],
			license: ['livechat-enterprise'],
			body: isUnitPayload,
			response: {
				200: savedUnitResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { unitData, unitMonitors, unitDepartments } = this.bodyParams;
			return API.v1.success(
				await LivechatEnterprise.saveUnit(
					null,
					unitData as Omit<IOmnichannelBusinessUnit, '_id'>,
					unitMonitors,
					unitDepartments,
					this.userId,
				),
			);
		},
	)
	.get(
		'livechat/units/:id',
		{
			summary: 'Get a Unit',
			tags: ['Omnichannel Units'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Get details of a specific unit.

Permission required: \`manage-livechat-units\``,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								_id: 'LnM2rzbknjYSkkd5p',
								name: 'Sales Unit',
								visibility: 'public',
								type: 'u',
								numMonitors: 1,
								numDepartments: 2,
								_updatedAt: '2022-09-15T11:44:15.721Z',
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				id: 'The unit ID.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-units'],
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<IOmnichannelBusinessUnit | null>({
					...unitResponseSchema,
					nullable: true,
					properties: { ...unitResponseSchema.properties, success: { type: 'boolean', enum: [true] } },
					required: [...unitResponseSchema.required, 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { id } = this.urlParams;
			const unit = await findUnitById({
				unitId: id,
				userId: this.userId,
			});

			return API.v1.success(unit);
		},
	)
	.post(
		'livechat/units/:id',
		{
			summary: 'Update Unit',
			tags: ['Omnichannel Units'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Permission required: \`manage-livechat-units\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|9.1.0         | Unknown top-level body fields return \`400\`. Validation error messages changed. |
|4.2.0         | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							unitData: {
								name: 'unitxx2',
								visibility: 'private',
							},
							unitMonitors: [
								{
									monitorId: 'GT67Tv6x5p5y5xZWN',
									username: 'testerio',
								},
							],
							unitDepartments: [
								{
									departmentId: 'CgM4vfNNtj8t4QEMd',
								},
							],
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								name: 'unitxx2',
								visibility: 'private',
								type: 'u',
								numMonitors: 1,
								numDepartments: 1,
								_updatedAt: '2021-12-06T14:40:59.478Z',
								_id: 'o5zNtKy7BcTMgyXtm',
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'must NOT have additional properties [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				id: 'The unit ID.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-units'],
			license: ['livechat-enterprise'],
			body: isUnitPayload,
			response: {
				200: savedUnitResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { unitData, unitMonitors, unitDepartments } = this.bodyParams;
			const { id } = this.urlParams;

			return API.v1.success(
				await LivechatEnterprise.saveUnit(
					id,
					unitData as Omit<IOmnichannelBusinessUnit, '_id'>,
					unitMonitors,
					unitDepartments,
					this.userId,
				),
			);
		},
	)
	.delete(
		'livechat/units/:id',
		{
			summary: 'Delete a Unit',
			tags: ['Omnichannel Units'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Permission required: \`manage-livechat-units\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|4.2.0         | Added       |`,
			parameterDescriptions: {
				id: 'The unit ID.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-units'],
			license: ['livechat-enterprise'],
			response: {
				200: ajv.compile<number>({ type: 'number' }),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { id } = this.urlParams;

			return API.v1.success((await LivechatEnterprise.removeUnit(id, this.userId)).deletedCount);
		},
	)
	.get(
		'livechat/units/:unitId/departments',
		{
			summary: 'Get Departments by Unit ID',
			tags: ['Omnichannel Units'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Permission required: \`manage-livechat-units\``,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								departments: [
									{
										_id: 'MfvRXBwEWY6tTwqFh',
										enabled: true,
										name: 'C',
										description: 'test dept',
										showOnRegistration: true,
										showOnOfflineForm: true,
										requestTagBeforeClosingChat: true,
										email: 'C@test.com',
										chatClosingTags: ['please add a tag'],
										offlineMessageChannelName: '',
										maxNumberSimultaneousChat: '2',
										visitorInactivityTimeoutInSeconds: '0',
										abandonedRoomsCloseCustomMessage: 'closed',
										waitingQueueMessage: 'please wait!',
										departmentsAllowedToForward: '',
										_updatedAt: '2022-12-14T14:44:51.923Z',
										numAgents: 5,
										ancestors: ['TGjc7wN84KxQup9cF'],
										parentId: 'TGjc7wN84KxQup9cF',
										fallbackForwardDepartment: 'KgCzEB2gWngKp9JF3',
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
				unitId: 'The unit ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-units'],
			license: ['livechat-enterprise'],
			query: isUnitDepartmentsProps,
			response: {
				200: unitDepartmentsResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { unitId } = this.urlParams;

			const { departments, total } = await findAllDepartmentsByUnit(unitId, offset, count);

			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	)
	.get(
		'livechat/units/:unitId/departments/available',
		{
			summary: 'Get Available Departments by Unit Id',
			tags: ['Omnichannel Units'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Permission required: \`manage-livechat-units\``,
			examples: {
				query: {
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
										enabled: false,
										name: 'Missing Money',
										description: '',
										showOnRegistration: false,
										showOnOfflineForm: false,
										requestTagBeforeClosingChat: false,
										email: 'test@test.com',
										chatClosingTags: [],
										offlineMessageChannelName: 'Livestream',
										abandonedRoomsCloseCustomMessage: '',
										waitingQueueMessage: '',
										departmentsAllowedToForward: [],
										fallbackForwardDepartment: '',
										_updatedAt: '2023-11-29T12:48:03.843Z',
										numAgents: 3,
										type: 'd',
										ancestors: ['6567236571f856761e61c9a2'],
										parentId: '6567236571f856761e61c9a2',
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
				sort: 'Accepted for compatibility; not used by this endpoint.',
				unitId: 'The unit ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				text: 'Filter the result with the text.',
				onlyMyDepartments: 'Whether you want the result for the departments that you are part of.',
			},
			authRequired: true,
			permissionsRequired: ['manage-livechat-units'],
			license: ['livechat-enterprise'],
			query: isUnitAvailableDepartmentsProps,
			response: {
				200: unitDepartmentsResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { unitId } = this.urlParams;
			const { text, onlyMyDepartments } = this.queryParams;

			const { departments, total } = await findAllDepartmentsAvailable(
				this.userId,
				unitId,
				offset,
				count,
				text,
				onlyMyDepartments === 'true',
			);

			return API.v1.success({
				departments,
				count: departments.length,
				offset,
				total,
			});
		},
	);

type LivechatUnitsEndpoints = ExtractRoutesFromAPI<typeof livechatUnitsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatUnitsEndpoints {}
}
