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
import { findInquiries, findOneInquiryByRoomId } from './lib/inquiries';
import { returnRoomAsInquiry } from '../../../lib/omnichannel/rooms';
import { takeInquiry } from '../../../lib/omnichannel/takeInquiry';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';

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
