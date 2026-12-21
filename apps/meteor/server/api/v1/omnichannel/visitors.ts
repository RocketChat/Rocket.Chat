import type { ILivechatVisitor, IMessage, IOmnichannelRoom } from '@rocket.chat/core-typings';
import { Messages, LivechatRooms } from '@rocket.chat/models';
import {
	ajv,
	isLivechatVisitorsInfoProps,
	isGETLivechatVisitorsPagesVisitedRoomIdParams,
	isGETLivechatVisitorsChatHistoryRoomRoomIdVisitorVisitorIdParams,
	isGETLivechatVisitorsSearchChatsRoomRoomIdVisitorVisitorIdParams,
	isGETLivechatVisitorsAutocompleteParams,
	isLivechatRidMessagesProps,
	isGETLivechatVisitorsSearch,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedResult, VisitorSearchChatsResult } from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';

import { API } from '../..';
import { canAccessRoomAsync } from '../../../lib/authorization';
import { normalizeMessagesForUser } from '../../../lib/utils/lib/normalizeMessagesForUser';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import {
	findVisitorInfo,
	findVisitedPages,
	findChatHistory,
	searchChats,
	findVisitorsToAutocomplete,
	findVisitorsByEmailOrPhoneOrNameOrUsernameOrCustomField,
} from './lib/visitors';

const livechatVisitorsEndpoints = API.v1
	.get(
		'livechat/visitors.info',
		{
			summary: 'Get Visitor Information by ID',
			tags: ['Omnichannel Visitors'],
			description: `Retrieve information for a Livechat visitor by ID.

Permission required: \`view-l-room\`

The response does not include the visitor \`token\`. To obtain a token, register or update the visitor using <a href='https://docs.rocket.chat/apidocs/register-livechat-visitor' target='_blank'>Register a New Livechat Visitor</a>, which returns the token in the response.

The response may include \`externalIds\` when the visitor has been linked to an external system by an omnichannel app (e.g. WhatsApp BSUID). This field cannot be set through REST registration endpoints.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.5.0   | The \`token\` field is no longer returned in the response. Retrieve the token from the visitor registration endpoint instead. |
| 8.4.0   | Added \`externalIds\` field to the visitor response. |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								visitor: {
									_id: '6a22b1765528fa64dd29de70',
									username: 'guest-10',
									status: 'online',
									ts: '2026-06-05T11:22:30.664Z',
									_updatedAt: '2026-06-05T11:22:30.665Z',
									name: 'Postman Test Visitor',
									phone: [
										{
											phoneNumber: '+15551234567',
										},
									],
									visitorEmails: [
										{
											address: 'postman-test@example.com',
										},
									],
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'visitorId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'visitor-not-found',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				visitorId: 'The visitor ID.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isLivechatVisitorsInfoProps,
			response: {
				200: ajv.compile<{ visitor: Omit<ILivechatVisitor, 'token'> }>({
					type: 'object',
					properties: {
						visitor: { type: 'object' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['visitor', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const visitor = await findVisitorInfo({ visitorId: this.queryParams.visitorId });
			return API.v1.success(visitor);
		},
	)
	.get(
		'livechat/visitors.pagesVisited/:roomId',
		{
			summary: 'Get Pages Visited by Livechat Visitor',
			tags: ['Omnichannel Visitors'],
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								pages: [
									{
										_id: '6523fbf5a2f73c7460e18d60',
										t: 'livechat_navigation_history',
										ts: '2023-10-09T13:11:17.968Z',
										msg: 'Document - https://s3.amazonaws.com/uploads.use1.cloud.rocket.cht.html%22',
										u: {
											_id: 'rocket.cat',
											username: 'rocket.cat',
											name: 'Rocket.Cat',
										},
										groupable: false,
										navigation: {
											page: {
												change: 'url',
												title: 'Document',
												location: {
													href: 'https://s3.amazonaws.com/uploads.use1.cloud.rocket.cht.html%22',
												},
											},
											token: '54fc5544030bcecda053311cb6b98920bdf953f242c12',
										},
										expireAt: 1699449077968,
										_updatedAt: '2023-10-09T13:12:00.608Z',
										rid: 'MmGnqizEa8pvc9LRg',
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
				sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"ts": -1}`.',
				roomId: 'The room ID.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETLivechatVisitorsPagesVisitedRoomIdParams,
			response: {
				200: ajv.compile<PaginatedResult<{ pages: IMessage[] }>>({
					type: 'object',
					properties: {
						pages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['pages', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const pages = await findVisitedPages({
				roomId: this.urlParams.roomId,
				pagination: {
					offset,
					count,
					sort,
				},
			});
			return API.v1.success(pages);
		},
	)
	.get(
		'livechat/visitors.chatHistory/room/:roomId/visitor/:visitorId',
		{
			summary: 'Get Livechat Visitor Chat History',
			tags: ['Omnichannel Visitors'],
			description: `Get the chat history of a Livechat visitor. The response does not include the visitor \`token\` in the \`v\` and \`lastMessage\` objects.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Removed the visitor \`token\` from \`v\` and \`lastMessage\`. |`,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								history: [
									{
										_id: 'hhMKhHnnbY79mGs9K',
										msgs: 2,
										usersCount: 1,
										lm: '2021-07-22T17:17:04.937Z',
										fname: 'Maria',
										t: 'l',
										ts: '2021-07-22T17:17:04.216Z',
										departmentId: 'CAJioQNAvLnYWTy8i',
										v: {
											_id: 'QyBAKC5Wc8tcv6cco',
											username: 'guest-537',
											status: 'online',
											lastMessageTs: '2021-07-22T17:17:04.937Z',
										},
										cl: false,
										open: true,
										_updatedAt: '2021-07-22T17:17:05.078Z',
										departmentAncestors: ['sriw2wmP2Zz2pPrre'],
										lastMessage: {
											_id: 'YfrxZ6gmaYLpPTxFP',
											rid: 'hhMKhHnnbY79mGs9K',
											msg: 'hi',
											alias: 'Maria',
											ts: '2021-07-22T17:17:04.937Z',
											u: {
												_id: 'QyBAKC5Wc8tcv6cco',
												username: 'guest-537',
												name: 'Maria',
											},
											unread: true,
											_updatedAt: '2021-07-22T17:17:05.044Z',
											urls: [],
											mentions: [],
											channels: [],
											md: [
												{
													type: 'PARAGRAPH',
													value: [
														{
															type: 'PLAIN_TEXT',
															value: 'hi',
														},
													],
												},
											],
											newRoom: false,
											showConnecting: true,
										},
										metrics: {
											reaction: {
												fd: '2021-07-22T17:17:04.449Z',
												ft: 0.233,
												tt: 0.233,
											},
											response: {
												avg: 0.233,
												fd: '2021-07-22T17:17:04.449Z',
												ft: 0.233,
												total: 1,
												tt: 0.233,
											},
											v: {
												lq: '2021-07-22T17:17:04.937Z',
											},
										},
										waitingResponse: true,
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
				roomId: 'The room ID.',
				visitorId: 'The visitor ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETLivechatVisitorsChatHistoryRoomRoomIdVisitorVisitorIdParams,
			response: {
				200: ajv.compile<PaginatedResult<{ history: IOmnichannelRoom[] }>>({
					type: 'object',
					properties: {
						history: { type: 'array', items: { type: 'object' } },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['history', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();
			const history = await findChatHistory({
				userId: this.userId,
				roomId: this.urlParams.roomId,
				visitorId: this.urlParams.visitorId,
				pagination: {
					offset,
					count,
					sort,
				},
			});

			return API.v1.success(history);
		},
	)
	.get(
		'livechat/visitors.searchChats/room/:roomId/visitor/:visitorId',
		{
			summary: 'Search Visitor Chat',
			tags: ['Omnichannel Visitors'],
			description: `Get the Livechat chats for a visitor. Set \`closedChatsOnly\` to \`true\` to return closed chats, and \`servedChatsOnly\` to \`true\` to return chats joined by an agent.

The response omits the visitor \`token\` from \`v\` and from \`closingMessage\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Removed the visitor \`token\` from \`v\` and \`closingMessage\`. |`,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								history: [
									{
										_id: 'hhMKhHnnbY79mGs9K',
										msgs: 2,
										fname: 'Maria',
										ts: '2021-07-22T17:17:04.216Z',
										v: {
											_id: 'QyBAKC5Wc8tcv6cco',
											username: 'guest-537',
											status: 'online',
											lastMessageTs: '2021-07-22T17:17:04.937Z',
										},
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
				roomId: 'The room ID.',
				visitorId: 'The visitor ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'Sort the events in the ascending (`1`) or descending (`-1`) order. By default, the result is sorted in descending order. The most recent chats are returned first. Enter the value as: `sort[ts]=1` or `sort[ts]=-1`. Here `ts` refers to timestamp.',
				searchText: 'Enter the text to search for within the chat.',
				closedChatsOnly: 'Filter the results to display only closed chats. The value can be `"true"` or `"false"`.',
				servedChatsOnly: 'Filter the results to display only chats that are joined by agents. The value can be `"true"` or `"false"`.',
				source: 'Filter the results by the source of the chat. The value can be: `widget`, `sms`, `api`, `email`, `app`, `other`.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETLivechatVisitorsSearchChatsRoomRoomIdVisitorVisitorIdParams,
			response: {
				200: ajv.compile<PaginatedResult<{ history: VisitorSearchChatsResult[] }>>({
					type: 'object',
					properties: {
						history: { type: 'array', items: { type: 'object' } },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['history', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { roomId, visitorId } = this.urlParams;
			const { searchText, closedChatsOnly, servedChatsOnly, source } = this.queryParams;
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();
			const history = await searchChats({
				userId: this.userId,
				roomId,
				visitorId,
				searchText,
				closedChatsOnly,
				servedChatsOnly,
				source,
				pagination: {
					offset,
					count,
					sort,
				},
			});
			return API.v1.success(history);
		},
	)
	.get(
		'livechat/visitors.autocomplete',
		{
			summary: 'Autocomplete Visitors',
			tags: ['Omnichannel Visitors'],
			description: `Search for visitors by name.

Permission required: \`view-l-room\`


### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`conditions\` field from the \`selector\` parameter.       |
| 8.8.0   | Deprecated the \`conditions\` field in the \`selector\` parameter. |`,
			examples: {
				query: {
					selector: '{"exceptions":[],"term":"Jane"}',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								items: [
									{
										_id: '6400be90fa0ed7dd90509300',
										username: 'guest-5',
										name: 'Jane',
										custom_name: 'guest-5 - An agent',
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
								error: "must have required property 'selector' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				selector: 'A JSON string containing the search `term` and an optional array of visitor IDs to exclude in `exceptions`.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETLivechatVisitorsAutocompleteParams,
			response: {
				200: ajv.compile<{ items: (Pick<ILivechatVisitor, '_id' | 'name' | 'username'> & { custom_name: string })[] }>({
					type: 'object',
					properties: {
						items: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									_id: { type: 'string' },
									name: { type: 'string' },
									username: { type: 'string' },
									custom_name: { type: 'string', nullable: true },
								},
								required: ['_id'],
								additionalProperties: false,
							},
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['items', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { selector } = this.queryParams;
			const { term, exceptions } = JSON.parse(selector);

			return API.v1.success(
				await findVisitorsToAutocomplete({
					selector: { term, exceptions },
				}),
			);
		},
	)
	.get(
		'livechat/visitors.search',
		{
			summary: 'Search Visitors by Term',
			tags: ['Omnichannel Visitors'],
			description: 'Search Livechat visitors using a specific term.',
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								visitors: [
									{
										_id: '6410749f28384134ed600ce4',
										username: 'guest-14',
										name: 'James',
										visitorEmails: [
											{
												address: 'pilebe6631@kaudat.com',
											},
										],
										lastChat: {
											_id: 'eJ5ZzeT2XkLtcBkMM',
											ts: '2023-03-14T13:21:02.239Z',
										},
									},
									{
										_id: '63db8d4990fe6eda42ad429a',
										username: 'guest-3',
										name: 'James',
										visitorEmails: [
											{
												address: 'f.r@rocket.chat',
											},
										],
										lastChat: {
											_id: '82htiMFZLCtvRFqZi',
											ts: '2023-02-06T12:34:53.392Z',
										},
									},
								],
								count: 2,
								offset: 0,
								total: 2,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'term' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				term: "The visitor's name, username, email, or phone.",
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: `Sort the results by ascending (\`1\`) or descending (\`-1\`) order. The following options are available:
 * \`ts\`: Sort by timestamp. For example, \`sort={"ts":1}\` or \`sort={"ts":-1}\`. By default, results are sorted in descending order of timestamp.
 * \`lastChat.ts\`: Last chat timestamp. For example, \`sort={"lastChat.ts":1}\` or \`sort={"lastChat":-1}\`.
 * \`name\`: Visitor name. For example, \`sort={"name":1}\` or \`sort={"name":-1}\`.
 * \`username\`: Visitor username. For example, \`sort={"username":1}\` or \`sort={"username":-1}\`.`,
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETLivechatVisitorsSearch,
			response: {
				200: ajv.compile<
					PaginatedResult<{
						visitors: Pick<ILivechatVisitor, '_id' | 'username' | 'name' | 'phone' | 'livechatData' | 'visitorEmails' | 'lastChat'>[];
					}>
				>({
					type: 'object',
					properties: {
						visitors: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									_id: { type: 'string' },
									username: { type: 'string' },
									name: { type: 'string' },
									phone: { type: 'array', items: { type: 'object' }, nullable: true },
									livechatData: { type: 'object' },
									visitorEmails: { type: 'array', items: { type: 'object' }, nullable: true },
									lastChat: { type: 'object' },
								},
								required: ['_id'],
								additionalProperties: false,
							},
						},
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['visitors', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { term } = this.queryParams;

			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const nameOrUsername = term ? new RegExp(escapeRegExp(term), 'i') : undefined;

			return API.v1.success(
				await findVisitorsByEmailOrPhoneOrNameOrUsernameOrCustomField({
					emailOrPhone: term,
					nameOrUsername,
					pagination: {
						offset,
						count,
						sort,
					},
				}),
			);
		},
	)
	.get(
		'livechat/:rid/messages',
		{
			summary: 'Get Livechat Messages',
			tags: ['Livechat Messages'],
			description: `View the messages of a specific Livechat room.

Permission required: \`view-l-room\``,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Example 1': {
							value: {
								messages: [
									{
										_id: 'hmnQoYcnSJp7c9f2v',
										rid: 'dCBiZX3XPWyPsa6pt',
										ts: '2025-10-16T11:17:07.068Z',
										msg: '',
										groupable: false,
										file: {
											_id: '68f0d43201e202fefed836cf',
											name: 'video-designs (1).png',
											type: 'image/png',
											size: 17466,
											format: 'png',
										},
										files: [
											{
												_id: '68f0d43201e202fefed836cf',
												name: 'video-designs (1).png',
												type: 'image/png',
												size: 17466,
												format: 'png',
											},
											{
												_id: '68f0d43301e202fefed836d1',
												name: 'thumb-video-designs (1).png',
												type: 'image/png',
												size: 14848,
												format: 'png',
											},
										],
										attachments: [
											{
												title: 'video-designs (1).png',
												title_link: '/file-upload/68f0d43201e202fefed836cf/video-designs%20(1).png',
												title_link_download: true,
												image_dimensions: {
													width: 480,
													height: 301,
												},
												image_preview:
													'/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAUACADASIAAhEBAxEB/8QAGQABAAMBAQAAAAAAAAAAAAAAAAIDBAUI/8QAHRAAAgIDAAMAAAAAAAAAAAAAAQIAAwQRMQUhIv/EABUBAQEAAAAAAAAAAAAAAAAAAAAB/8QAFxEBAQEBAAAAAAAAAAAAAAAAAAERQf/aAAwDAQACEQMRAD8A8qqCzAKNk8EtbGvW4VNUwsPF17kKXNVquvVO5vt8pdZnpklvpRoHUszqXWNca5rjUKmNg6uvcqYFWIYaI6J0a/KXJnvkhvthrepgusNtrO3WOzFzhLUIiJFIiIH/2Q==',
												image_url: '/file-upload/68f0d43301e202fefed836d1/video-designs%20(1).png',
												image_type: 'image/png',
												image_size: 17466,
												type: 'file',
												description: '',
											},
										],
										u: {
											_id: 'C38WSSzrGd2NCjzqJ',
											username: 'test.cat',
											name: 'Test Cat',
										},
										_updatedAt: '2025-11-12T10:24:44.420Z',
										urls: [],
										mentions: [],
										channels: [],
									},
									{
										_id: '6j9hrchZBHwZHpsF2',
										rid: 'dCBiZX3XPWyPsa6pt',
										msg: 'hello',
										ts: '2025-10-16T11:16:58.948Z',
										u: {
											_id: 'C38WSSzrGd2NCjzqJ',
											username: 'test.cat',
											name: 'Test Cat',
										},
										_updatedAt: '2025-11-12T10:24:44.420Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'hello',
													},
												],
											},
										],
									},
									{
										_id: 'CfD55oXeSvvC3jmZS',
										rid: 'dCBiZX3XPWyPsa6pt',
										msg: 'hello',
										token: '2c9035b72dec31be7e9ccbb3cbd9952394ea41c1517b76c528d403c00a3fccf9',
										alias: 'swayyy',
										ts: '2025-10-16T11:16:36.406Z',
										u: {
											_id: '68f0d41001e202fefed836af',
											username: 'guest-49',
											name: 'swayyy',
										},
										_updatedAt: '2025-10-16T11:16:36.447Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'hello',
													},
												],
											},
										],
									},
								],
								offset: 0,
								count: 50,
								total: 3,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'invalid-room',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				rid: 'The room ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				searchTerm: 'Enter a term that you want to search in the messages.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isLivechatRidMessagesProps,
			response: {
				200: ajv.compile<PaginatedResult<{ messages: IMessage[] }>>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						count: { type: 'number' },
						offset: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();
			const { searchTerm } = this.queryParams;

			const room = await LivechatRooms.findOneById(this.urlParams.rid);

			if (!room) {
				throw new Error('invalid-room');
			}

			if (!(await canAccessRoomAsync(room, this.user))) {
				throw new Error('not-allowed');
			}

			const { cursor, totalCount } = Messages.findLivechatClosedMessages(this.urlParams.rid, searchTerm, {
				sort: sort || { ts: -1 },
				skip: offset,
				limit: count,
			});

			const [messages, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				messages: await normalizeMessagesForUser(messages, this.userId),
				offset,
				count,
				total,
			});
		},
	);

type LivechatVisitorsEndpoints = ExtractRoutesFromAPI<typeof livechatVisitorsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatVisitorsEndpoints {}
}
