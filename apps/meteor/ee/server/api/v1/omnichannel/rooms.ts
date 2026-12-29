import { OmnichannelEEService } from '@rocket.chat/core-services';
import type { IOmnichannelRoom } from '@rocket.chat/core-typings';
import { LivechatRooms, Subscriptions } from '@rocket.chat/models';
import {
	isLivechatRoomOnHoldProps,
	isLivechatRoomResumeOnHoldProps,
	isPOSTLivechatRoomPriorityParams,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';
import * as z from 'zod';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { documentedParameters } from '../../../../../server/api/lib/documentedParameters';
import { hasPermissionAsync } from '../../../../../server/lib/authorization/hasPermission';
import { i18n } from '../../../../../server/lib/i18n';
import { removePriorityFromRoom, updateRoomPriority } from './lib/priorities';

const livechatRoomsEndpoints = API.v1
	.post(
		'livechat/room.onHold',
		{
			summary: 'Put Omnichannel Room on Hold',
			tags: ['Omnichannel Rooms'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto"></div>

Put an active conversation on hold.`,
			examples: {
				body: {
					'Example 1': {
						value: {
							roomId: 'Z7223PfNPwH7ihQPh',
						},
					},
				},
				response: {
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
			authRequired: true,
			permissionsRequired: ['on-hold-livechat-room'],
			body: isLivechatRoomOnHoldProps,
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { roomId } = this.bodyParams;

			type Room = Pick<IOmnichannelRoom, '_id' | 't' | 'open' | 'onHold' | 'u' | 'lastMessage' | 'servedBy'>;

			const room = await LivechatRooms.findOneById<Room>(roomId, {
				projection: { _id: 1, t: 1, open: 1, onHold: 1, u: 1, lastMessage: 1, servedBy: 1 },
			});
			if (!room) {
				throw new Error('error-invalid-room');
			}

			const subscription = await Subscriptions.findOneByRoomIdAndUserId(roomId, this.userId, { projection: { _id: 1 } });
			if (!subscription && !(await hasPermissionAsync(this.user, 'on-hold-others-livechat-room'))) {
				throw new Error('Not_authorized');
			}

			const onHoldBy = { _id: this.userId, username: this.user.username, name: this.user.name };
			const comment = i18n.t('Omnichannel_On_Hold_manually', {
				user: onHoldBy.name || `@${onHoldBy.username}`,
			});

			await OmnichannelEEService.placeRoomOnHold(room, comment, this.user);

			return API.v1.success();
		},
	)
	.post(
		'livechat/room.resumeOnHold',
		{
			summary: 'Resume Room On-Hold',
			tags: ['Omnichannel Rooms'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto"></div>

Use this endpoint to resume a room that was on-hold. Permission required: \`view-l-room\``,
			examples: {
				body: {
					'Example 1': {
						value: {
							roomId: 'dCBiZX3XPWyPsa6pt',
						},
					},
				},
				response: {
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
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			body: isLivechatRoomResumeOnHoldProps,
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { roomId } = this.bodyParams;
			if (!roomId || roomId.trim() === '') {
				throw new Error('invalid-param');
			}

			type Room = Pick<IOmnichannelRoom, '_id' | 't' | 'open' | 'onHold' | 'servedBy' | 'u' | 'lastMessage'>;

			const room = await LivechatRooms.findOneById<Room>(roomId, {
				projection: { t: 1, open: 1, onHold: 1, servedBy: 1 },
			});
			if (!room) {
				throw new Error('error-invalid-room');
			}

			const subscription = await Subscriptions.findOneByRoomIdAndUserId(roomId, this.userId, { projection: { _id: 1 } });
			if (!subscription && !(await hasPermissionAsync(this.user, 'on-hold-others-livechat-room'))) {
				throw new Error('Not_authorized');
			}

			const { name, username, _id: userId } = this.user;
			const onHoldBy = { _id: userId, username, name };
			const comment = i18n.t('Omnichannel_on_hold_chat_resumed_manually', {
				user: onHoldBy.name || `@${onHoldBy.username}`,
			});

			await OmnichannelEEService.resumeRoomOnHold(room, comment, this.user, true);

			return API.v1.success();
		},
	)
	.post(
		'livechat/room/:rid/priority',
		{
			summary: 'Set Omnichannel Room Priority',
			tags: ['Omnichannel Rooms'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto"></div>

Set the priority of an Omnichannel room.

Permission required: \`view-l-room\`

### Changelog
| Version | Description  |
| ------- |--------------|
| 6.0.0  | Added         |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							priorityId: '64007cc2fa0ed7dd905092e6',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'priorityId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			params: documentedParameters({ rid: z.string().describe('The room ID.') }),
			authRequired: true,
			body: isPOSTLivechatRoomPriorityParams,
			permissionsRequired: ['view-l-room'],
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid } = this.urlParams;
			const { priorityId } = this.bodyParams;

			if (!this.user.username) {
				return API.v1.failure('Invalid user');
			}

			await updateRoomPriority(
				rid,
				{
					_id: this.user._id,
					name: this.user.name || '',
					username: this.user.username,
				},
				priorityId,
			);

			return API.v1.success();
		},
	)
	.delete(
		'livechat/room/:rid/priority',
		{
			summary: 'Remove Omnichannel Room Priority',
			tags: ['Omnichannel Rooms'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto"></div>

Remove the priority set to an Omnichannel room.

Permission required: \`view-l-room\`

### Changelog
| Version | Description  |
| ------- |--------------|
| 6.0.0  | Added         |`,
			params: documentedParameters({ rid: z.string().describe('The room ID.') }),
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid } = this.urlParams;

			if (!this.user.username) {
				return API.v1.failure('Invalid user');
			}

			await removePriorityFromRoom(rid, {
				_id: this.user._id,
				name: this.user.name || '',
				username: this.user.username,
			});

			return API.v1.success();
		},
	);

type LivechatRoomsEndpoints = ExtractRoutesFromAPI<typeof livechatRoomsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatRoomsEndpoints {}
}
