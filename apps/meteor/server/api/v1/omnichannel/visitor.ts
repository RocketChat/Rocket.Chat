import { ClientSafeError } from '@rocket.chat/core-services';
import type { ILivechatVisitor, IOmnichannelRoom, IRoom, UserStatus } from '@rocket.chat/core-typings';
import { LivechatVisitors as VisitorsRaw, LivechatRooms } from '@rocket.chat/models';
import { registerGuest } from '@rocket.chat/omni-core';
import {
	ajv,
	isLivechatVisitorStatusProps,
	isPOSTLivechatVisitorProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { findGuest, normalizeHttpHeaderData } from './lib/livechat';
import { callbacks } from '../../../lib/callbacks';
import { setMultipleVisitorCustomFields } from '../../../lib/omnichannel/custom-fields';
import { notifyGuestStatusChanged, removeContactsByVisitorId } from '../../../lib/omnichannel/guests';
import { livechatLogger } from '../../../lib/omnichannel/logger';
import { saveRoomInfo } from '../../../lib/omnichannel/rooms';
import { settings } from '../../../settings';
import type { ExtractRoutesFromAPI } from '../../ApiClass';

const livechatVisitorEndpoints = API.v1
	.post(
		'livechat/visitor',
		{
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			body: isPOSTLivechatVisitorProps,
			response: {
				200: ajv.compile<{ visitor: ILivechatVisitor | null }>({
					type: 'object',
					properties: {
						visitor: { type: 'object', nullable: true },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['visitor', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { customFields, id, token, name, email, department, phone, username, connectionData } = this.bodyParams.visitor;

			if (!token?.trim()) {
				throw new ClientSafeError('error-invalid-token', 'Token cannot be empty', { method: 'livechat/visitor' });
			}

			const guest = {
				token,
				...(id && { id }),
				...(name && { name }),
				...(email && { email }),
				...(department && { department }),
				...(username && { username }),
				...(connectionData && { connectionData }),
				...(phone && typeof phone === 'string' && { phone: { number: phone } }),
				connectionData: normalizeHttpHeaderData(this.request.headers),
			};

			const visitor = await registerGuest(guest, {
				shouldConsiderIdleAgent: settings.get<boolean>('Livechat_enabled_when_agent_idle'),
				shouldConsiderOfflineAgent: settings.get<boolean>('Livechat_accept_chats_with_no_agents'),
			});
			if (!visitor) {
				throw new ClientSafeError('error-livechat-visitor-registration', 'Error registering visitor', {
					method: 'livechat/visitor',
				});
			}

			const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: this.userId });
			// If it's updating an existing visitor, it must also update the roomInfo
			const rooms = await LivechatRooms.findOpenByVisitorToken(visitor?.token, {}, extraQuery).toArray();
			await Promise.all(
				rooms.map(
					(room: IRoom) =>
						visitor &&
						saveRoomInfo(room, {
							_id: visitor._id,
							name: visitor.name,
							phone: visitor.phone?.[0]?.phoneNumber,
							livechatData: visitor.livechatData as { [k: string]: string },
						}),
				),
			);

			if (!Array.isArray(customFields) || !customFields.length) {
				return API.v1.success({ visitor });
			}

			const result = await setMultipleVisitorCustomFields(visitor, customFields);

			if (!result) {
				return API.v1.success({ visitor });
			}

			return API.v1.success({ visitor: await VisitorsRaw.findOneEnabledById(visitor._id) });
		},
	)
	.get(
		'livechat/visitor/:token',
		{
			response: {
				200: ajv.compile<{ visitor: ILivechatVisitor }>({
					type: 'object',
					properties: {
						visitor: { type: 'object' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['visitor', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const visitor = await VisitorsRaw.getVisitorByToken(this.urlParams.token, {});

			if (!visitor) {
				throw new ClientSafeError('invalid-token');
			}

			return API.v1.success({ visitor });
		},
	)
	.delete(
		'livechat/visitor/:token',
		{
			response: {
				200: ajv.compile<{ visitor: { _id: string; ts: string } }>({
					type: 'object',
					properties: {
						visitor: {
							type: 'object',
							properties: {
								_id: { type: 'string' },
								ts: { type: 'string' },
							},
							required: ['_id', 'ts'],
							additionalProperties: false,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['visitor', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const visitor = await VisitorsRaw.getVisitorByToken(this.urlParams.token, {});
			if (!visitor) {
				throw new ClientSafeError('invalid-token');
			}
			const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: this.userId });
			const rooms = await LivechatRooms.findOpenByVisitorToken(
				this.urlParams.token,
				{
					projection: {
						name: 1,
						t: 1,
						cl: 1,
						u: 1,
						usernames: 1,
						servedBy: 1,
					},
				},
				extraQuery,
			).toArray();

			// if gdpr is enabled, bypass rooms check
			if (rooms?.length && !settings.get('Livechat_Allow_collect_and_store_HTTP_header_informations')) {
				throw new ClientSafeError('visitor-has-open-rooms', 'Cannot remove visitors with opened rooms');
			}

			const { _id } = visitor;
			try {
				await removeContactsByVisitorId({ _id });
				return API.v1.success({
					visitor: {
						_id,
						ts: new Date().toISOString(),
					},
				});
			} catch (e) {
				livechatLogger.error({ msg: 'Error removing visitor', err: e });
				throw new ClientSafeError('error-removing-visitor', 'An error ocurred while deleting visitor');
			}
		},
	)
	.get(
		'livechat/visitor/:token/room',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			response: {
				200: ajv.compile<{ rooms: Pick<IOmnichannelRoom, '_id' | 'name' | 't' | 'cl' | 'u' | 'usernames' | 'servedBy'>[] }>({
					type: 'object',
					properties: {
						rooms: { type: 'array', items: { type: 'object' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['rooms', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: this.userId });
			const rooms = await LivechatRooms.findOpenByVisitorToken(
				this.urlParams.token,
				{
					projection: {
						name: 1,
						t: 1,
						cl: 1,
						u: 1,
						usernames: 1,
						servedBy: 1,
					},
				},
				extraQuery,
			).toArray();
			return API.v1.success({ rooms });
		},
	)
	.post(
		'livechat/visitor.status',
		{
			body: isLivechatVisitorStatusProps,
			response: {
				200: ajv.compile<{ token: string; status: string }>({
					type: 'object',
					properties: {
						token: { type: 'string' },
						status: { type: 'string' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['token', 'status', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { token, status } = this.bodyParams;

			const guest = await findGuest(token);
			if (!guest) {
				throw new ClientSafeError('invalid-token');
			}

			await notifyGuestStatusChanged(token, status as UserStatus);

			return API.v1.success({ token, status });
		},
	);

// The livechat widget (packages/livechat) reads these routes' types from rest-typings, so they keep their declaration there.
type LivechatVisitorEndpoints = Omit<
	ExtractRoutesFromAPI<typeof livechatVisitorEndpoints>,
	'/v1/livechat/visitor' | '/v1/livechat/visitor/:token'
>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatVisitorEndpoints {}
}
