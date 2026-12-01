import type { IOmnichannelRoom, IOmnichannelRoomWithDepartment } from '@rocket.chat/core-typings';
import { LivechatRooms } from '@rocket.chat/models';
import {
	ajv,
	isGETLivechatRoomsParams,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';

import { API } from '../..';
import { findRooms } from './lib/rooms';
import { hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';

const validateDateParams = (property: string, date?: string) => {
	let parsedDate: { start?: string; end?: string } | undefined = undefined;
	if (date) {
		parsedDate = JSON.parse(date) as { start?: string; end?: string };
	}

	if (parsedDate?.start && isNaN(Date.parse(parsedDate.start))) {
		throw new Error(`The "${property}.start" query parameter must be a valid date.`);
	}
	if (parsedDate?.end && isNaN(Date.parse(parsedDate.end))) {
		throw new Error(`The "${property}.end" query parameter must be a valid date.`);
	}
	return parsedDate;
};

const isBoolean = (value?: string | boolean): boolean => value === 'true' || value === 'false' || typeof value === 'boolean';

const roomsResponseSchema = ajv.compile<PaginatedResult<{ rooms: IOmnichannelRoomWithDepartment[] }>>({
	type: 'object',
	properties: {
		rooms: { type: 'array', items: { type: 'object' } },
		count: { type: 'number' },
		offset: { type: 'number' },
		total: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['rooms', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const roomsFiltersResponseSchema = ajv.compile<{ filters: IOmnichannelRoom['source'][] }>({
	type: 'object',
	properties: {
		filters: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					type: { type: 'string' },
					id: { type: 'string' },
					alias: { type: 'string' },
					sidebarIcon: { type: 'string' },
					defaultIcon: { type: 'string' },
				},
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['filters', 'success'],
	additionalProperties: false,
});

const livechatRoomsEndpoints = API.v1
	.get(
		'livechat/rooms',
		{
			authRequired: true,
			query: isGETLivechatRoomsParams,
			response: {
				200: roomsResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort, fields } = await this.parseJsonQuery();
			const { agents, departmentId, open, tags, roomName, onhold, queued, units } = this.queryParams;
			const { createdAt, customFields, closedAt } = this.queryParams;

			const createdAtParam = validateDateParams('createdAt', createdAt);
			const closedAtParam = validateDateParams('closedAt', closedAt);

			const hasAdminAccess = await hasPermissionAsync(this.user, 'view-livechat-rooms');
			const hasAgentAccess =
				(await hasPermissionAsync(this.user, 'view-l-room')) &&
				Array.isArray(agents) &&
				agents.includes(this.userId) &&
				agents.length === 1;
			if (!hasAdminAccess && !hasAgentAccess) {
				return API.v1.forbidden();
			}

			let parsedCf: { [key: string]: string } | undefined = undefined;
			if (customFields) {
				try {
					const parsedCustomFields = JSON.parse(customFields) as { [key: string]: string };
					if (typeof parsedCustomFields !== 'object' || Array.isArray(parsedCustomFields) || parsedCustomFields === null) {
						throw new Error('Invalid custom fields');
					}

					// Model's already checking for the keys, so we don't need to do it here.
					parsedCf = parsedCustomFields;
				} catch (e) {
					throw new Error('The "customFields" query parameter must be a valid JSON.', { cause: e });
				}
			}

			return API.v1.success(
				await findRooms({
					agents,
					roomName,
					departmentId: departmentId as string | undefined,
					...(isBoolean(open) && { open: open === true || open === 'true' }),
					createdAt: createdAtParam,
					closedAt: closedAtParam,
					tags,
					customFields: parsedCf,
					onhold,
					queued,
					units,
					options: { offset, count, sort, fields },
					callerId: this.userId,
				}),
			);
		},
	)
	.get(
		'livechat/rooms/filters',
		{
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			response: {
				200: roomsFiltersResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			return API.v1.success({
				filters: (await LivechatRooms.findAvailableSources().toArray())[0].fullTypes,
			});
		},
	);

type LivechatRoomsEndpoints = ExtractRoutesFromAPI<typeof livechatRoomsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatRoomsEndpoints {}
}
