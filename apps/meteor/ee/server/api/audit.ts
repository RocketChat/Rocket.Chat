import type { IAuditLog, IMessage, IUser, IRoom } from '@rocket.chat/core-typings';
import { Rooms, AuditLog, ServerEvents } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	isServerEventsAuditSettingsProps,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';
import { convertSubObjectsIntoPaths } from '@rocket.chat/tools';

import { API } from '../../../server/api/api';
import { getPaginationItems } from '../../../server/api/lib/getPaginationItems';
import { findUsersOfRoom } from '../../../server/lib/findUsersOfRoom';
import { getUsersHiddenFrom, redactHiddenUsers } from '../../../server/lib/statusVisibility/hiddenUsers';
import { auditGetAuditionsMethod, auditGetMessagesMethod, auditGetOmnichannelMessagesMethod } from '../lib/audit/functions';

type AuditRoomMembersParams = PaginatedRequest<{
	roomId: string;
	filter: string;
}>;

const auditRoomMembersSchema = {
	type: 'object',
	properties: {
		roomId: { type: 'string', minLength: 1 },
		filter: { type: 'string' },
		...paginationQueryProperties,
		sort: { type: 'string' },
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isAuditRoomMembersProps = ajvQuery.compile<AuditRoomMembersParams>(auditRoomMembersSchema);

type AuditAuditionsParams = { startDate: string; endDate: string };

const auditAuditionsSchema = {
	type: 'object',
	properties: {
		startDate: { type: 'string', minLength: 1 },
		endDate: { type: 'string', minLength: 1 },
	},
	required: ['startDate', 'endDate'],
	additionalProperties: false,
};

const isAuditAuditionsProps = ajvQuery.compile<AuditAuditionsParams>(auditAuditionsSchema);

type AuditMessagesPayload = {
	rid?: string;
	startDate: string;
	endDate: string;
	users: string[];
	msg: string;
	type: string;
	visitor?: string;
	agent?: string;
};

const auditMessagesSchema = {
	type: 'object',
	properties: {
		rid: { type: 'string' },
		startDate: { type: 'string', minLength: 1 },
		endDate: { type: 'string', minLength: 1 },
		users: { type: 'array', items: { type: 'string' } },
		msg: { type: ['string', 'null'] },
		type: { type: 'string' },
		visitor: { type: ['string', 'null'] },
		agent: { type: ['string', 'null'] },
	},
	required: ['startDate', 'endDate', 'users', 'msg', 'type'],
	additionalProperties: false,
};

const isAuditMessagesProps = ajv.compile<AuditMessagesPayload>(auditMessagesSchema);

type AuditOmnichannelMessagesPayload = {
	startDate: string;
	endDate: string;
	users: string[];
	msg: string;
	type: string;
	visitor?: string;
	agent?: string;
};

const auditOmnichannelMessagesSchema = {
	type: 'object',
	properties: {
		startDate: { type: 'string', minLength: 1 },
		endDate: { type: 'string', minLength: 1 },
		users: { type: 'array', items: { type: 'string' } },
		msg: { type: ['string', 'null'] },
		type: { type: 'string' },
		visitor: { type: ['string', 'null'] },
		agent: { type: ['string', 'null'] },
	},
	required: ['startDate', 'endDate', 'users', 'msg', 'type'],
	additionalProperties: false,
};

const isAuditOmnichannelMessagesProps = ajv.compile<AuditOmnichannelMessagesPayload>(auditOmnichannelMessagesSchema);

declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'/v1/audit/rooms.members': {
			GET: (
				params: AuditRoomMembersParams,
			) => PaginatedResult<{ members: Pick<IUser, '_id' | 'name' | 'username' | 'status' | '_updatedAt'>[] }>;
		};

		'/v1/audit.auditions': {
			GET: (params: AuditAuditionsParams) => { auditions: IAuditLog[] };
		};

		'/v1/audit.messages': {
			POST: (params: AuditMessagesPayload) => { messages: IMessage[] };
		};

		'/v1/audit.omnichannelMessages': {
			POST: (params: AuditOmnichannelMessagesPayload) => { messages: IMessage[] };
		};
	}
}

const auditRoomMembersResponseSchema = ajv.compile<
	PaginatedResult<{ members: Pick<IUser, '_id' | 'name' | 'username' | 'status' | '_updatedAt'>[] }>
>({
	type: 'object',
	properties: {
		members: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					name: { type: 'string' },
					username: { type: 'string' },
					nickname: { type: 'string' },
					status: { type: 'string', enum: ['online', 'away', 'offline', 'busy', 'disabled'] },
					avatarETag: { type: 'string' },
					federated: { type: 'boolean' },
					_updatedAt: { type: 'string', format: 'date-time' },
				},
				required: ['_id'],
				additionalProperties: false,
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['members', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'audit/rooms.members',
	{
		summary: 'Audit and Get Room Members',
		tags: ['Rooms'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Audit any public or private room and view the room members. You don't need to be a member of the room.

Permission required: \`view-members-list-all-rooms\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 6.12.0   | Added       |`,
		examples: {
			query: {
				roomId: '66cd971f6fcbb8e8b3cf8e69',
				count: 50,
				offset: 50,
			},
			response: {
				200: {
					'Example 1': {
						value: {
							members: [
								{
									_id: 'FSA63o85Poa2EQvAH',
									status: 'offline',
									name: 'cat kate',
									username: 'cat.kate',
									_updatedAt: '2024-08-27T09:07:03.795Z',
								},
							],
							count: 1,
							offset: 0,
							total: 1,
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'roomId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomId: 'Enter the room ID that you want to audit.',
			filter: 'Filter the results using the text that you want to view.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		permissionsRequired: ['view-members-list-all-rooms'],
		query: isAuditRoomMembersProps,
		license: ['auditing'],
		response: {
			200: auditRoomMembersResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { roomId, filter } = this.queryParams;
		const { count: limit, offset: skip } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		const room = await Rooms.findOneById<Pick<IRoom, '_id' | 'name' | 'fname'>>(roomId, { projection: { _id: 1, name: 1, fname: 1 } });
		if (!room) {
			return API.v1.notFound();
		}

		const hidden = await getUsersHiddenFrom(this.userId);

		const { cursor, totalCount } = await findUsersOfRoom({
			rid: room._id,
			hidden,
			filter,
			skip,
			limit,
			...(sort?.username && { sort: { username: sort.username } }),
		});

		const [members, total] = await Promise.all([cursor.toArray(), totalCount]);

		await AuditLog.insertOne({
			ts: new Date(),
			results: total,
			u: {
				_id: this.user._id,
				username: this.user.username,
				name: this.user.name,
				...(this.user.avatarETag && { avatarETag: this.user.avatarETag }),
			},
			fields: {
				msg: 'Room_members_list',
				rids: [room._id],
				type: 'room_member_list',
				room: room.name || room.fname,
				filters: filter,
			},
		});

		return API.v1.success({
			members: redactHiddenUsers(members, hidden),
			count: members.length,
			offset: skip,
			total,
		});
	},
);

API.v1.get(
	'audit.settings',
	{
		summary: 'Get Settings Audit Events',
		tags: ['Audit'],
		parameterDescriptions: {
			actor:
				'Only returns events performed by this actor; an object whose properties (`type`, `_id`, `username`, `ip`, `useragent`, `reason`) must all match.',
			end: 'Only returns events up to this date and time (defaults to now); must be a valid date.',
			settingId: 'Only returns events that changed the setting with this ID.',
			sort: 'JSON object ordering by timestamp, `{"ts": 1}` or `{"ts": -1}`; only the `ts` key is honored and the default is `{"ts": -1}`.',
			start: 'Only returns events since this date and time (defaults to the epoch); must be a valid date.',
		},
		response: {
			200: ajv.compile({
				additionalProperties: false,
				type: 'object',
				properties: {
					events: {
						type: 'array',
						items: {
							type: 'object',
						},
					},
					...paginatedResponseProperties,
					success: {
						type: 'boolean',
						description: 'Indicates if the request was successful.',
					},
				},
				required: ['events', 'count', 'offset', 'total', 'success'],
			}),
			400: ajv.compile({
				type: 'object',
				properties: {
					success: {
						type: 'boolean',
						enum: [false],
					},
					error: {
						type: 'string',
					},
					errorType: {
						type: 'string',
					},
				},
				required: ['success', 'error'],
			}),
		},
		query: isServerEventsAuditSettingsProps,
		authRequired: true,
		permissionsRequired: ['can-audit'],
		license: ['auditing'],
	},
	async function action() {
		const { start, end, settingId, actor } = this.queryParams;

		if (start && isNaN(Date.parse(start))) {
			return API.v1.failure('The "start" query parameter must be a valid date.');
		}

		if (end && isNaN(Date.parse(end))) {
			return API.v1.failure('The "end" query parameter must be a valid date.');
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();
		const _sort = { ts: sort?.ts ? sort?.ts : -1 };

		const { cursor, totalCount } = ServerEvents.findPaginated(
			{
				...(settingId && { 'data.key': 'id', 'data.value': settingId }),
				...(actor && convertSubObjectsIntoPaths({ actor })),
				ts: {
					$gte: start ? new Date(start) : new Date(0),
					$lte: end ? new Date(end) : new Date(),
				},
				t: 'settings.changed',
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
			events,
			count: events.length,
			offset,
			total,
		});
	},
);

const auditAuditionsResponseSchema = ajv.compile<{ auditions: IAuditLog[] }>({
	type: 'object',
	properties: {
		auditions: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					_updatedAt: { type: 'string', format: 'date-time' },
					ts: { type: 'string', format: 'date-time' },
					results: { type: 'number' },
					u: {
						type: 'object',
						properties: {
							_id: { type: 'string' },
							username: { type: 'string' },
							name: { type: 'string' },
							avatarETag: { type: 'string' },
						},
						required: ['_id'],
						additionalProperties: false,
					},
					fields: {
						type: 'object',
						properties: {
							type: { type: 'string' },
							msg: { type: ['string', 'null'] },
							startDate: { type: ['string', 'null'], format: 'date-time' },
							endDate: { type: ['string', 'null'], format: 'date-time' },
							rids: { type: ['array', 'null'], items: { type: 'string' } },
							room: { type: ['string', 'null'] },
							users: { type: ['array', 'null'], items: { type: 'string' } },
							visitor: { type: ['string', 'null'] },
							agent: { type: ['string', 'null'] },
							filters: { type: ['string', 'null'] },
						},
						required: ['type'],
						additionalProperties: false,
					},
				},
				required: ['_id', 'ts', 'results', 'u', 'fields'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['auditions', 'success'],
	additionalProperties: false,
});

// `messages` items are full IMessage documents. A strict `$ref` to IMessage fails response
// validation because its attachment union is a `oneOf` whose branches overlap on file/quote
// attachments (AJV `passingSchemas: 0,1`), so real audit results with attachments would 400.
// Kept relaxed until the IMessage attachment schema gains discriminators.
const auditMessagesResponseSchema = ajv.compile<{ messages: IMessage[] }>({
	type: 'object',
	properties: {
		messages: { type: 'array', items: { type: 'object' } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['messages', 'success'],
	additionalProperties: false,
});

const auditErrorResponseSchema = ajv.compile({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		error: { type: 'string' },
		errorType: { type: 'string' },
	},
	required: ['success', 'error'],
});

const parseDateOrFail = (value: string, name: string): Date => {
	const ts = Date.parse(value);
	if (Number.isNaN(ts)) {
		throw new Error(`The "${name}" parameter must be a valid date.`);
	}
	return new Date(ts);
};

API.v1.get(
	'audit.auditions',
	{
		summary: 'List Auditions',
		tags: ['Audit'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Lists the audit searches performed during a specified period. This endpoint requires a license that includes the \`auditing\` module. Dates use ISO 8601 format. Requests are limited to ten per minute.

This endpoint replaces the \`auditGetAuditions\` real-time method, which was removed in 9.0.0.

**Permission required**:
- \`can-audit-log\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Added       |`,
		examples: {
			query: {
				startDate: '2026-08-01T00:00:00.000Z',
				endDate: '2026-08-20T23:59:59.999Z',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							auditions: [],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			startDate: 'The beginning of the period to list, as an ISO date string.',
			endDate: 'The end of the period to list, as an ISO date string.',
		},
		authRequired: true,
		permissionsRequired: ['can-audit-log'],
		query: isAuditAuditionsProps,
		license: ['auditing'],
		rateLimiterOptions: { numRequestsAllowed: 10, intervalTimeInMS: 60000 },
		response: {
			200: auditAuditionsResponseSchema,
			400: auditErrorResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const startDate = parseDateOrFail(this.queryParams.startDate, 'startDate');
		const endDate = parseDateOrFail(this.queryParams.endDate, 'endDate');

		const auditions = await auditGetAuditionsMethod(this.userId, startDate, endDate);
		return API.v1.success({ auditions });
	},
);

API.v1.post(
	'audit.messages',
	{
		summary: 'Audit Messages',
		tags: ['Audit'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Searches messages for an audit and records the search in the audit log. This endpoint requires a license that includes the \`auditing\` module. Dates use ISO 8601 format. Requests are limited to ten per minute.

This endpoint replaces the \`auditGetMessages\` real-time method, which was removed in 9.0.0.

**Permission required**:
- \`can-audit\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						rid: 'GENERAL',
						startDate: '2026-08-01T00:00:00.000Z',
						endDate: '2026-08-20T23:59:59.999Z',
						users: ['dana.reyes'],
						msg: 'incident report',
						type: 'u',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							messages: [
								{
									_id: '7aDSXtjMA3KPLxLjt',
									rid: 'GENERAL',
									msg: 'Please share the incident report',
									ts: '2026-08-12T09:14:03.412Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'dana.reyes',
										name: 'Dana Reyes',
									},
								},
							],
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['can-audit'],
		body: isAuditMessagesProps,
		license: ['auditing'],
		rateLimiterOptions: { numRequestsAllowed: 10, intervalTimeInMS: 60000 },
		response: {
			200: auditMessagesResponseSchema,
			400: auditErrorResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { rid, users, msg, type, visitor, agent } = this.bodyParams;
		const startDate = parseDateOrFail(this.bodyParams.startDate, 'startDate');
		const endDate = parseDateOrFail(this.bodyParams.endDate, 'endDate');

		const messages = await auditGetMessagesMethod(this.userId, {
			rid,
			startDate,
			endDate,
			users,
			msg,
			type,
			visitor,
			agent,
		});

		return API.v1.success({ messages });
	},
);

API.v1.post(
	'audit.omnichannelMessages',
	{
		summary: 'Audit Omnichannel Messages',
		tags: ['Audit'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Searches <a href="https://docs.rocket.chat/docs/omnichannel" target="_blank">Omnichannel</a> messages for an audit and records the search in the audit log. This endpoint requires a license that includes the \`auditing\` module. Dates use ISO 8601 format. Requests are limited to ten per minute.

This endpoint replaces the \`auditGetOmnichannelMessages\` real-time method, which was removed in 9.0.0.

**Permission required**:
- \`can-audit\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						startDate: '2026-08-01T00:00:00.000Z',
						endDate: '2026-08-20T23:59:59.999Z',
						users: ['dana.reyes'],
						msg: 'refund',
						type: 'u',
						visitor: '8f4c2d1e9a7b6c5d3e2f1a0b',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							messages: [
								{
									_id: '5RQ4SBL3NuZKsqxaF',
									rid: 'pMtJcZDsvKLnGKQ2C',
									msg: 'I would like to request a refund',
									ts: '2026-08-14T16:02:51.006Z',
									u: {
										_id: '8f4c2d1e9a7b6c5d3e2f1a0b',
										username: 'guest-482',
										name: 'Alex Doe',
									},
								},
							],
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['can-audit'],
		body: isAuditOmnichannelMessagesProps,
		license: ['auditing'],
		rateLimiterOptions: { numRequestsAllowed: 10, intervalTimeInMS: 60000 },
		response: {
			200: auditMessagesResponseSchema,
			400: auditErrorResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { users, msg, type, visitor, agent } = this.bodyParams;
		const startDate = parseDateOrFail(this.bodyParams.startDate, 'startDate');
		const endDate = parseDateOrFail(this.bodyParams.endDate, 'endDate');

		const messages = await auditGetOmnichannelMessagesMethod(this.userId, {
			startDate,
			endDate,
			users,
			msg,
			type,
			visitor,
			agent,
		});

		return API.v1.success({ messages });
	},
);
