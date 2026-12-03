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

import { findUnits, findUnitById, findUnitMonitors, findUnitsOfUser } from './lib/units';
import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { hasPermissionAsync } from '../../../../../server/lib/authorization/hasPermission';
import { findAllDepartmentsAvailable, findAllDepartmentsByUnit } from '../../../lib/omnichannel/Department';
import { LivechatEnterprise } from '../../../lib/omnichannel/LivechatEnterprise';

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
		text: { type: 'string', nullable: true },
		sort: { type: 'string', nullable: true },
		...paginationQueryProperties,
	},
	additionalProperties: false,
});

const isUnitDepartmentsProps = ajvQuery.compile<PaginatedRequest>({
	type: 'object',
	properties: {
		sort: { type: 'string', nullable: true },
		...paginationQueryProperties,
	},
	additionalProperties: true,
});

const isUnitAvailableDepartmentsProps = ajvQuery.compile<PaginatedRequest<{ text?: string; onlyMyDepartments?: string }>>({
	type: 'object',
	properties: {
		text: { type: 'string', nullable: true },
		onlyMyDepartments: { type: 'string', nullable: true },
		sort: { type: 'string', nullable: true },
		...paginationQueryProperties,
	},
	additionalProperties: true,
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
			authRequired: true,
			permissionsRequired: { GET: [] },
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
			authRequired: true,
			permissionsRequired: { POST: ['manage-livechat-units'] },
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
