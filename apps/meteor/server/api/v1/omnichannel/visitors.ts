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
