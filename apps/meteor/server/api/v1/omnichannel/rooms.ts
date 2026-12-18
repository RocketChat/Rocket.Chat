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
import { hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { findRooms } from './lib/rooms';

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
			summary: 'Get List of Omnichannel Rooms',
			tags: ['Omnichannel Rooms'],
			description: `Retrieves a list of Omnichannel rooms. You can use the available query parameters to filter the response.
At least one of the following permissions is required:
* \`view-livechat-rooms\`
* \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
|7.0.0             | Remove support of filtering by agent's username |
|2.4.0             | Added support to the parameter \`roomName\`|
|2.0.0             | Added       |`,
			examples: {
				query: {
					agents: "['b32h3b2hhwb25d']",
					departmentId: 'AkzpHAvZpdnuchw2a',
					open: true,
					createdAt: '{"start": "2018-01-26T00:11:22.345Z", "end": "2018-01-26T00:11:22.345Z"}',
					closedAt: '{"start": "2018-01-26T00:11:22.345Z", "end": "2018-01-26T00:11:22.345Z"}',
					tags: "['rocket', 'chat']",
					customFields: '{"docId": "aobEdbYhXfu5hkeqG"}',
					roomName: 'room-name',
					units: "['b32h3b2hhwb25d', 'b32h3b2aaaa']",
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								rooms: [
									{
										_id: '9dQMveZhqxiDgCM3B',
										msgs: 1,
										usersCount: 1,
										lm: '2019-08-09T20:18:02.350Z',
										fname: 'Marcos Defendi',
										t: 'l',
										ts: '2019-08-09T20:18:02.108Z',
										v: {
											_id: 'xh45w4y7oPW5SiMJu',
											username: 'guest-4',
											token: 'xn5hdkyptei11m07f3me',
											status: 'online',
										},
										servedBy: {
											_id: '3kyWm8PsmwhC7xgwg',
											username: 'marcos',
											ts: '2019-08-09T20:18:02.109Z',
										},
										cl: false,
										open: true,
										waitingResponse: true,
										departmentId: 'xnmXQmytuvxp2TuSC',
										_updatedAt: '2019-08-09T20:19:34.856Z',
										lastMessage: {
											_id: 'TBEz7zSCBaKsfyrzc',
											rid: '9dQMveZhqxiDgCM3B',
											msg: 'Hello',
											token: 'xn5hdkyptei11m07f3me',
											alias: 'Marcos Defendi',
											ts: '2019-08-09T20:18:02.350Z',
											u: {
												_id: 'xh45w4y7oPW5SiMJu',
												username: 'guest-4',
												name: 'Marcos Defendi',
											},
											_updatedAt: '2019-08-09T20:18:02.383Z',
											mentions: [],
											channels: [],
											newRoom: false,
											showConnecting: false,
										},
										metrics: {
											v: {
												lq: '2019-08-09T20:18:02.350Z',
											},
										},
										livechatData: {
											docId: '0310584343112',
										},
										tags: ['rocket', 'chat'],
										name: 'Marcos Defendi',
									},
								],
								count: 1,
								offset: 1,
								total: 7,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				agents: 'A list of agent IDs.',
				departmentId: 'The department ID. You can also enter multiple IDs as an array of string values.',
				open: 'If it should filter by open/closed rooms.',
				createdAt: 'An object representing when the room was created (can also be filtered only with `start` or `end`).',
				closedAt: 'An object representing when the room was closed (can also be filtered only with `start` or `end`).',
				tags: 'A list of tags.',
				customFields: 'An object with custom fields to be filtered (previously created and populated at custom fields endpoints)',
				roomName: "The room's name.",
				onhold: 'Whether you want to include rooms that are on hold or not.',
				queued: 'Whether you want to include queued rooms or not.',
				units: 'Enter the unit IDs you want to include as an array of string values.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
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
			summary: 'View Omnichannel Room Sources',
			tags: ['Omnichannel Rooms'],
			description:
				'Use this endpoint to view the sources of the Omnichannel rooms, for example, an app or the Livechat widget. Permission required: `view-l-room`',
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								filters: [
									{},
									{
										type: 'app',
										id: '5e3dadaa-e774-40d8-b3a4-b93b91747168',
										alias: 'WhatsApp Cloud',
										sidebarIcon: 'whatsapp',
										defaultIcon: 'whatsapp',
									},
									{
										type: 'app',
										id: '99ecc706-ca5a-4b8f-bbaf-c28de243f1db',
										alias: 'WhatsApp Sandbox',
										sidebarIcon: 'whatsapp',
										defaultIcon: 'whatsapp',
									},
									{
										type: 'app',
										id: 'fc96e832-5472-49e4-aace-1521a7ebeaa6',
										alias: 'Telegram',
										sidebarIcon: 'telegram',
										defaultIcon: 'telegram',
									},
									{
										type: 'sms',
									},
									{
										type: 'widget',
									},
								],
								success: true,
							},
						},
					},
				},
			},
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
