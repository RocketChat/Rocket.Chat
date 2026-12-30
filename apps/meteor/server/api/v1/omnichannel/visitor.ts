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
import * as z from 'zod';

import { API } from '../..';
import { callbacks } from '../../../lib/callbacks';
import { setMultipleVisitorCustomFields } from '../../../lib/omnichannel/custom-fields';
import { notifyGuestStatusChanged, removeContactsByVisitorId } from '../../../lib/omnichannel/guests';
import { livechatLogger } from '../../../lib/omnichannel/logger';
import { saveRoomInfo } from '../../../lib/omnichannel/rooms';
import { settings } from '../../../settings';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { documentedParameters } from '../../lib/documentedParameters';
import { findGuest, normalizeHttpHeaderData } from './lib/livechat';

const livechatVisitorEndpoints = API.v1
	.post(
		'livechat/visitor',
		{
			summary: 'Register Livechat Visitor',
			tags: ['Omnichannel Visitors'],
			description: `Register a visitor's information before creating a new Omnichannel room. You can set basic information such as name, phone, custom fields, and the initial department.

The response may include \`externalIds\` when the visitor has been linked to an external system by an omnichannel app. This field cannot be set through this endpoint's request body.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Unknown top-level body fields return \`400\`. Validation error messages changed. |
| 8.4.0   | Added \`externalIds\` field to the visitor response. |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							visitor: {
								name: 'Livechat Visitor',
								email: 'visitor@rocket.chat',
								department: 'Support',
								token: 'iNKE8a6k6cjbqWhWd',
								phone: '55 51 5555-5555',
								customFields: [
									{
										key: 'address',
										value: 'Rocket.Chat street',
										overwrite: true,
									},
								],
							},
						},
					},
				},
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
									token: 'test-token-12345',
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
								error: "must have required property 'token' [error-invalid-params]",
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
			summary: 'Get Visitor Information',
			tags: ['Omnichannel Visitors'],
			description: `Get the details of a specific visitor.

The response may include \`externalIds\` when the visitor has been linked to an external system by an omnichannel app.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.4.0   | Added \`externalIds\` field to the visitor response. |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								visitor: {
									_id: '6a22b1765528fa64dd29de70',
									username: 'guest-10',
									_updatedAt: '2026-06-05T11:22:30.665Z',
									token: 'test-token-12345',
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
									name: 'Postman Test Visitor',
								},
								success: true,
							},
						},
					},
				},
			},
			params: documentedParameters({ token: z.string().describe('The visitor token.') }),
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
			summary: 'Delete Visitor',
			tags: ['Omnichannel Visitors'],
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								visitor: {
									_id: '47Dajwh9DjpnTAugW',
									ts: '2021-07-18T13:28:38.962Z',
								},
								success: true,
							},
						},
					},
				},
			},
			params: documentedParameters({ token: z.string().describe('The visitor token.') }),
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
			summary: 'Get Open Conversation of a Visitor',
			tags: ['Omnichannel Visitors'],
			description: 'Retrieve open conversations associated with a particular visitor.',
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								rooms: [
									{
										_id: 'D2hej3mmvkwyB4HR6',
										t: 'l',
										cl: false,
										servedBy: {
											_id: 'XycfA5CetCPuEjqxw',
											username: 'kim.jane',
											ts: '2021-07-18T11:50:38.822Z',
										},
									},
								],
								success: true,
							},
						},
					},
				},
			},
			params: documentedParameters({ token: z.string().describe('The visitor token.') }),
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
			summary: "Set Visitor's Status",
			tags: ['Omnichannel Visitors'],
			description: `Update an Omnichannel visitor's status in their conversations. The new status appears on all of the visitor's conversations, including conversations waiting in the queue. The status saved on the visitor's record doesn't change.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Unknown top-level body fields return \`400\`. Validation error messages changed. |
| 0.74.0  | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							token: '54fc5544030bcecda0533',
							status: 'busy',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								token: '54fc5544030bcecda0533',
								status: 'busy',
								success: true,
							},
						},
					},
					400: {
						'Missing Token': {
							value: {
								success: false,
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Missing Status': {
							value: {
								success: false,
								error: "must have required property 'status' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Invalid Visitor Token': {
							value: {
								success: false,
								error: '[invalid-token]',
								errorType: 'invalid-token',
							},
						},
						'Invalid Field Type': {
							value: {
								success: false,
								error: 'must be string [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
						'Unknown Body Property': {
							value: {
								success: false,
								error: 'must NOT have additional properties [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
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
