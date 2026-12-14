import { VideoConf } from '@rocket.chat/core-services';
import type { VideoConferenceRoomWithOngoingCall } from '@rocket.chat/core-services';
import type { ConferenceInstructions, IVideoConferenceRoom } from '@rocket.chat/core-typings';
import {
	ajv,
	isVideoConfRoomCreateProps,
	isVideoConfRoomDeleteProps,
	isVideoConfRoomInfoProps,
	isVideoConfRoomListProps,
	isVideoConfRoomRenameProps,
	isVideoConfRoomStartProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { availabilityErrors } from '../../../lib/videoConference/constants';
import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';
import { allowsRinging } from '../../lib/videoConference/allowsRinging';
import { assertCanManageLink } from '../../lib/videoConference/assertCanManageLink';
import { canManageConferenceRoom } from '../../lib/videoConference/canManageConferenceRoom';
import { canStartConference } from '../../lib/videoConference/canStartConference';
import { videoConfProviders } from '../../lib/videoConfProviders';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';

const roomResponseSchema = ajv.compile<{ room: IVideoConferenceRoom }>({
	type: 'object',
	properties: {
		room: { $ref: '#/components/schemas/IVideoConferenceRoom' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['room', 'success'],
	additionalProperties: false,
});

const deleteResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const listResponseSchema = ajv.compile<{ rooms: VideoConferenceRoomWithOngoingCall[] }>({
	type: 'object',
	properties: {
		rooms: {
			type: 'array',
			items: {
				allOf: [
					{ $ref: '#/components/schemas/IVideoConferenceRoom' },
					{ type: 'object', properties: { ongoingCallId: { type: 'string' } } },
				],
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['rooms', 'success'],
	additionalProperties: false,
});

const infoResponseSchema = ajv.compile<{
	room: VideoConferenceRoomWithOngoingCall;
	canStart: boolean;
	reason?: 'error-video-conf-links-not-supported';
}>({
	type: 'object',
	properties: {
		room: {
			allOf: [{ $ref: '#/components/schemas/IVideoConferenceRoom' }, { type: 'object', properties: { ongoingCallId: { type: 'string' } } }],
		},
		canStart: { type: 'boolean' },
		reason: { type: 'string', enum: ['error-video-conf-links-not-supported'] },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['room', 'canStart', 'success'],
	additionalProperties: false,
});

const startResponseSchema = ajv.compile<{ data: ConferenceInstructions & { providerName: string } }>({
	type: 'object',
	properties: {
		data: {
			allOf: [
				{ $ref: '#/components/schemas/ConferenceInstructions' },
				{ type: 'object', properties: { providerName: { type: 'string' } }, required: ['providerName'] },
			],
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['data', 'success'],
	additionalProperties: false,
});

const linkWriteRateLimit = { numRequestsAllowed: 10, intervalTimeInMS: 60000 };

/** The provider errors a start answers with the provider's own diagnosis. */
const providerAvailabilityErrors = new Set(Object.values(availabilityErrors));

const errorResponses = {
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
};

const videoConferenceRoomsEndpoints = API.v1
	.post(
		'video-conference.rooms.create',
		{
			summary: 'Create a Conference Link',
			tags: ['Video Conference'],
			description: `Create a named conference link in a room. The link's address is random and stays the same for the life of the link. Rate limiting: 10 requests per 60000ms.

Takes the right to start a conference in the room, and the \`manage-conference-links\` permission for it. In a direct message, being in it is enough instead of the permission.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
			authRequired: true,
			body: isVideoConfRoomCreateProps,
			rateLimiterOptions: linkWriteRateLimit,
			response: { 200: roomResponseSchema, ...errorResponses },
		},
		async function action() {
			const { roomId, title } = this.bodyParams;

			if (!(await canStartConference(this.user, roomId)).canStart || !(await canManageConferenceRoom(this.user, roomId))) {
				throw new Error('error-not-allowed');
			}

			return API.v1.success({ room: await VideoConf.createRoom(this.userId, roomId, title) });
		},
	)
	.post(
		'video-conference.rooms.rename',
		{
			summary: 'Rename a Conference Link',
			tags: ['Video Conference'],
			description: `Rename a conference link. The address is kept, and a conference running from the link is not touched. Rate limiting: 10 requests per 60000ms.

Takes the \`manage-conference-links\` permission for the link's room. In a direct message, being in it is enough instead of the permission.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
			authRequired: true,
			body: isVideoConfRoomRenameProps,
			rateLimiterOptions: linkWriteRateLimit,
			response: { 200: roomResponseSchema, ...errorResponses },
		},
		async function action() {
			const { conferenceRoomId, title } = this.bodyParams;

			await assertCanManageLink(this.user, conferenceRoomId);

			return API.v1.success({ room: await VideoConf.renameRoom(conferenceRoomId, title) });
		},
	)
	.post(
		'video-conference.rooms.delete',
		{
			summary: 'Delete a Conference Link',
			tags: ['Video Conference'],
			description: `Delete a conference link. A conference running from the link is not touched. Rate limiting: 10 requests per 60000ms.

Takes the \`manage-conference-links\` permission for the link's room. In a direct message, being in it is enough instead of the permission.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
			authRequired: true,
			body: isVideoConfRoomDeleteProps,
			rateLimiterOptions: linkWriteRateLimit,
			response: { 200: deleteResponseSchema, ...errorResponses },
		},
		async function action() {
			const { conferenceRoomId } = this.bodyParams;

			await assertCanManageLink(this.user, conferenceRoomId);
			await VideoConf.deleteRoom(conferenceRoomId);

			return API.v1.success();
		},
	)
	.get(
		'video-conference.rooms.list',
		{
			summary: 'List Conference Links',
			tags: ['Video Conference'],
			description: `List the conference links of a room, each with \`ongoingCallId\` while a conference runs from it. Rate limiting: 15 requests per 3000ms.

Takes access to the room.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
			authRequired: true,
			query: isVideoConfRoomListProps,
			rateLimiterOptions: { numRequestsAllowed: 15, intervalTimeInMS: 3000 },
			response: { 200: listResponseSchema, ...errorResponses },
		},
		async function action() {
			const { roomId } = this.queryParams;

			if (!(await canAccessRoomIdAsync(roomId, this.userId))) {
				throw new Error('error-not-allowed');
			}

			return API.v1.success({ rooms: await VideoConf.listRooms(roomId) });
		},
	)
	.get(
		'video-conference.rooms.info',
		{
			summary: 'Get Conference Link Details',
			tags: ['Video Conference'],
			description: `Get the conference link at an address, with \`ongoingCallId\` while a conference runs from it, and whether the caller may start it. \`reason\` says why a link can't run here at all, such as a provider that does not support links. Rate limiting: 15 requests per 3000ms.

Takes access to the link's room.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
			authRequired: true,
			query: isVideoConfRoomInfoProps,
			rateLimiterOptions: { numRequestsAllowed: 15, intervalTimeInMS: 3000 },
			response: { 200: infoResponseSchema, ...errorResponses },
		},
		async function action() {
			const { url } = this.queryParams;

			const room = await VideoConf.getRoomByUrl(url);
			if (!room) {
				throw new Error('error-invalid-conference-room');
			}

			if (!(await canAccessRoomIdAsync(room.rid, this.userId))) {
				throw new Error('error-not-allowed');
			}

			const [{ canStart }, canRun] = await Promise.all([canStartConference(this.user, room.rid), VideoConf.canRunLink(room)]);

			return API.v1.success({
				room,
				canStart: canStart && canRun,
				...(!canRun && { reason: 'error-video-conf-links-not-supported' as const }),
			});
		},
	)
	.post(
		'video-conference.rooms.start',
		{
			summary: 'Start a Conference Link',
			tags: ['Video Conference'],
			description: `Start the conference of a link, or get the one already running from it. Two simultaneous starts end in one conference. Rate limiting: 3 requests per 60000ms.

Takes the right to start a conference in the link's room: \`call-management\` and the right to post there. \`allowRinging\` rings the room's members, in a direct message once the starter arrives in the call, and takes \`videoconf-ring-users\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
			authRequired: true,
			body: isVideoConfRoomStartProps,
			rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 60000 },
			response: { 200: startResponseSchema, ...errorResponses },
		},
		async function action() {
			const { conferenceRoomId, allowRinging: requestRinging } = this.bodyParams;

			const link = await VideoConf.getRoom(conferenceRoomId);
			if (!link) {
				throw new Error('error-invalid-conference-room');
			}

			if (!(await canStartConference(this.user, link.rid)).canStart) {
				throw new Error('error-not-allowed');
			}

			try {
				const providerName = videoConfProviders.getActiveProvider();
				if (!providerName) {
					throw new Error(availabilityErrors.NOT_ACTIVE);
				}

				const allowRinging = await allowsRinging(this.user, requestRinging);

				return API.v1.success({
					data: { ...(await VideoConf.startRoom(this.userId, conferenceRoomId, { allowRinging })), providerName },
				});
			} catch (e) {
				if (e instanceof Error && providerAvailabilityErrors.has(e.message)) {
					return API.v1.failure(await VideoConf.diagnoseProvider(this.userId, link.rid));
				}
				throw e;
			}
		},
	);

type VideoConferenceRoomsEndpoints = ExtractRoutesFromAPI<typeof videoConferenceRoomsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type -- module augmentation merges the routes into Endpoints; it has no members of its own
	interface Endpoints extends VideoConferenceRoomsEndpoints {}
}
