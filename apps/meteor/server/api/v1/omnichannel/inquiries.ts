import { isClientSafeError } from '@rocket.chat/core-services';
import { LivechatInquiryStatus } from '@rocket.chat/core-typings';
import type { ILivechatInquiryRecord } from '@rocket.chat/core-typings';
import { LivechatInquiry, LivechatDepartment, Users, LivechatRooms } from '@rocket.chat/models';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	isGETLivechatInquiriesListParams,
	isPOSTLivechatInquiriesTakeParams,
	isGETLivechatInquiriesQueuedForUserParams,
	isGETLivechatInquiriesGetOneParams,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
	isPOSTLivechatInquiriesReturnAsInquiry,
	POSTLivechatInquiriesReturnAsInquirySuccessResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { returnRoomAsInquiry } from '../../../lib/omnichannel/rooms';
import { takeInquiry } from '../../../lib/omnichannel/takeInquiry';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { findInquiries, findOneInquiryByRoomId } from './lib/inquiries';

const inquiryListItemSchema = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		rid: { type: 'string' },
		name: { type: 'string' },
		ts: { type: 'string' },
		status: { type: 'string' },
		department: { type: 'string' },
	},
	required: ['_id', 'rid', 'name', 'ts', 'status'],
	additionalProperties: false,
};

const paginatedInquiriesProperties = {
	count: { type: 'number' },
	offset: { type: 'number' },
	total: { type: 'number' },
	success: { type: 'boolean', enum: [true] },
} as const;

const livechatInquiriesEndpoints = API.v1
	.get(
		'livechat/inquiries.list',
		{
			summary: 'Get Inquiries List',
			tags: ['Omnichannel Inquiries'],
			description: `Lists all open inquiries. An incoming chat that has not yet been taken by the agent is called an inquiry. After it's been taken by the agent it is referred to as room.
Permission required: \`view-livechat-manager\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.2.0            | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								inquiries: [
									{
										_id: 'GpxfRo8TaPHfsnnC5',
										rid: 'EbQjtCosHJWLQmQYT',
										name: 'Marcos Defendi',
										ts: '2019-06-11T19:01:57.424Z',
										status: 'queued',
									},
								],
								offset: 0,
								count: 1,
								total: 1,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				department: 'The department ID or name.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: `Sort the inquiries in ascending (\`1\`) or descending (\`-1\`) order. The available options are:
 * \`ts\`: Sort by timestamp. \`sort={"ts": 1}\` or \`sort={"ts": -1}\` (newest first, default)
 * \`name\`: Sort by inquiry name. \`sort={"name": 1}\` or \`sort={"name": -1}\`
 * \`priorityWeight\`: Sort by priority of the inquiry. \`sort={"priorityWeight": 1}\` or \`sort={"priorityWeight": -1}\`
 * \`estimatedWaitingTimeQueue\`: Sort by the estimated waiting time in the queue. \`sort={"estimatedWaitingTimeQueue": 1}\` or \`sort={"estimatedWaitingTimeQueue": -1}\`
 * \`status\`: Sort by inquiry status. \`sort={"status": 1}\` or \`sort={"status": 1}\`
 * You can also use multiple options for the sort query. For example, \`sort={"estimatedWaitingTimeQueue": 1, "priorityWeight": -1}\`.`,
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			query: isGETLivechatInquiriesListParams,
			response: {
				200: ajv.compile<
					PaginatedResult<{ inquiries: Pick<ILivechatInquiryRecord, '_id' | 'rid' | 'name' | 'ts' | 'status' | 'department'>[] }>
				>({
					type: 'object',
					properties: { inquiries: { type: 'array', items: inquiryListItemSchema }, ...paginatedInquiriesProperties },
					required: ['inquiries', 'count', 'offset', 'total', 'success'],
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
			const { department } = this.queryParams;
			const ourQuery: { status: string; department?: string } = { status: 'queued' };
			if (department) {
				const departmentFromDB = await LivechatDepartment.findOneByIdOrName(department, { projection: { _id: 1 } });
				if (departmentFromDB) {
					ourQuery.department = departmentFromDB._id;
				}
			}
			// @ts-expect-error - attachments...
			const { cursor, totalCount } = LivechatInquiry.findPaginated(ourQuery, {
				sort: sort || { ts: -1 },
				skip: offset,
				limit: count,
				projection: {
					rid: 1,
					name: 1,
					ts: 1,
					status: 1,
					department: 1,
				},
			});

			const [inquiries, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				inquiries,
				offset,
				count: inquiries.length,
				total,
			});
		},
	)
	.post(
		'livechat/inquiries.take',
		{
			summary: 'Take Inquiry',
			tags: ['Omnichannel Inquiries'],
			description: `Join an open inquiry.
Permission required: \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.2.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							inquiryId: 'ByehQjC44FwMeiLbX',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'inquiryId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			body: isPOSTLivechatInquiriesTakeParams,
			response: {
				200: ajv.compile<{ inquiry?: void }>({
					type: 'object',
					properties: { success: { type: 'boolean', enum: [true] } },
					required: ['success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (this.bodyParams.userId && !(await Users.findOneById(this.bodyParams.userId, { projection: { _id: 1 } }))) {
				return API.v1.failure('The user is invalid');
			}
			return API.v1.success({
				inquiry: await takeInquiry(this.bodyParams.userId || this.userId, this.bodyParams.inquiryId, this.bodyParams.options),
			});
		},
	)
	.get(
		'livechat/inquiries.queuedForUser',
		{
			summary: 'List Queued User Inquiries',
			tags: ['Omnichannel Inquiries'],
			description: `Permission required: \`view-l-room\`
The \`livechat/inquiries.queued\` endpoint has been removed from 7.0. Use this endpoint instead.`,
			examples: {
				query: {
					offset: 50,
					count: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								inquiries: [
									{
										_id: 'xn5sKBatdkgDfjDLC',
										rid: '8AuphbFBSNBjeZQFs',
										name: 'hk',
										ts: '2021-07-22T14:28:57.987Z',
										department: 'CAJioQNAvLnYWTy8i',
										message: '',
										status: 'queued',
										v: {
											_id: 'hPF84vuahYBZugM8L',
											username: 'guest-535',
											token: 'zdynf0a9vsiiiq1dlf9abf',
											status: 'offline',
										},
										t: 'l',
										queueOrder: 1,
										estimatedWaitingTimeQueue: 0,
										estimatedServiceTimeAt: '2021-07-22T14:28:57.987Z',
										_updatedAt: '2021-07-22T14:37:28.470Z',
									},
									{
										_id: 'g6FY2B8PNwneteRG9',
										rid: 'iZ7XDSgcjBgczqko9',
										name: 'dk',
										ts: '2021-07-22T14:28:07.350Z',
										department: 'CAJioQNAvLnYWTy8i',
										message: '',
										status: 'queued',
										v: {
											_id: 'ycwLFcaH4ey9XYYvu',
											username: 'guest-534',
											token: 'ili20miimhh8x33ld0b5de',
											status: 'offline',
										},
										t: 'l',
										queueOrder: 1,
										estimatedWaitingTimeQueue: 0,
										estimatedServiceTimeAt: '2021-07-22T14:28:07.350Z',
										_updatedAt: '2021-07-22T14:28:24.521Z',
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
				department: 'The department ID or name.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETLivechatInquiriesQueuedForUserParams,
			response: {
				200: ajv.compile<PaginatedResult<{ inquiries: ILivechatInquiryRecord[] }>>({
					type: 'object',
					properties: { inquiries: { type: 'array', items: { type: 'object' } }, ...paginatedInquiriesProperties },
					required: ['inquiries', 'count', 'offset', 'total', 'success'],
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
			const { department } = this.queryParams;

			return API.v1.success(
				await findInquiries({
					userId: this.userId,
					department,
					status: LivechatInquiryStatus.QUEUED,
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
		'livechat/inquiries.getOne',
		{
			summary: 'Get Inquiry by Room',
			tags: ['Omnichannel Inquiries'],
			description: `Permission required: \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.4.0            | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								inquiry: {
									_id: '6560940c6a1ef5b1a2bf9324',
									rid: 'yy8SmYKfHQ6GZdnJp',
									name: 'kookie',
									ts: '2023-11-24T12:16:12.370Z',
									message: '',
									status: 'taken',
									v: {
										_id: '656090576a1ef5b1a2bf919b',
										username: 'guest-51',
										token: '38cc8c765bf77e943f6e4319c5891f6c04',
										status: 'online',
										activity: ['2023-11'],
									},
									t: 'l',
									priorityWeight: 99,
									estimatedWaitingTimeQueue: 9999999,
									source: {
										type: 'widget',
									},
									_updatedAt: '2023-11-24T12:27:43.852Z',
									lastMessage: {
										_id: 'Hjwmd7bBZTiEXrywn',
										rid: 'yy8SmYKfHQ6GZdnJp',
										msg: 'hello',
										ts: '2023-11-24T12:27:43.474Z',
										u: {
											_id: 'CkCPNcvsvCDfmWLqC',
											username: 'test.cat',
											name: 'testCat',
										},
										_updatedAt: '2023-11-24T12:27:43.820Z',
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
									takenAt: '2023-11-24T12:18:19.012Z',
								},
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
				roomId: 'The room ID.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETLivechatInquiriesGetOneParams,
			response: {
				200: ajv.compile<{ inquiry: ILivechatInquiryRecord | null }>({
					type: 'object',
					properties: { inquiry: { type: 'object', nullable: true }, success: { type: 'boolean', enum: [true] } },
					required: ['inquiry', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { roomId } = this.queryParams;

			return API.v1.success(
				await findOneInquiryByRoomId({
					roomId,
				}),
			);
		},
	)
	.post(
		'livechat/inquiries.returnAsInquiry',
		{
			summary: 'Move Chat to Inquiry',
			tags: ['Omnichannel Inquiries'],
			description: `This endpoint is used to move an open chat to the queue. Permission required: \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|7.12.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							roomId: 'iFzJuwGtkg4KB4keW',
							departmentId: '66fa9ec66ea9eba859b650b3',
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								result: true,
								success: true,
							},
						},
						'Inquiry already exists': {
							value: {
								result: false,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'room-closed',
							},
						},
					},
				},
			},
			response: {
				200: POSTLivechatInquiriesReturnAsInquirySuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			body: isPOSTLivechatInquiriesReturnAsInquiry,
		},
		async function action() {
			const { roomId, departmentId } = this.bodyParams;

			try {
				const room = await LivechatRooms.findOneById(roomId);
				if (!room) {
					return API.v1.failure('error-room-not-found');
				}

				const result = await returnRoomAsInquiry(room, departmentId);

				return API.v1.success({ result });
			} catch (error) {
				if (isClientSafeError(error) && typeof error.error === 'string') {
					return API.v1.failure(error.error);
				}

				return API.v1.failure('error-returning-inquiry');
			}
		},
	);

type LivechatInquiriesEndpoints = ExtractRoutesFromAPI<typeof livechatInquiriesEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatInquiriesEndpoints {}
}
