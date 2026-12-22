import { Authorization, VideoConf } from '@rocket.chat/core-services';
import type { VideoConference, VideoConferenceCapabilities, VideoConferenceInstructions } from '@rocket.chat/core-typings';
import {
	ajv,
	isVideoConfAddParticipantsProps,
	isVideoConfCallIdProps,
	isVideoConfInfoProps,
	isVideoConfJoinProps,
	isVideoConfListProps,
	isVideoConfRenameProps,
	isVideoConfRingProps,
	isVideoConfShareChatProps,
	isVideoConfStartProps,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { availabilityErrors } from '../../../lib/videoConference/constants';
import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';
import { canSendMessageAsync } from '../../lib/authorization/canSendMessage';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import type { BackgroundEffectsManifest } from '../../lib/video-conference/backgroundEffectsCatalogue';
import { getBackgroundEffectsCatalogue } from '../../lib/video-conference/backgroundEffectsCatalogue';
import { videoConfProviders } from '../../lib/videoConfProviders';
import { API } from '../api';
import { getPaginationItems } from '../lib/getPaginationItems';

const startResponseSchema = ajv.compile<{ data: VideoConferenceInstructions & { providerName: string } }>({
	type: 'object',
	properties: {
		data: {
			allOf: [
				{
					oneOf: [
						{ $ref: '#/components/schemas/DirectCallInstructions' },
						{ $ref: '#/components/schemas/ConferenceInstructions' },
						{ $ref: '#/components/schemas/LivechatInstructions' },
					],
				},
				{ type: 'object', properties: { providerName: { type: 'string' } }, required: ['providerName'] },
			],
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['data', 'success'],
	additionalProperties: false,
});

const joinResponseSchema = ajv.compile<{ url: string; providerName: string; callId?: string; rid?: string }>({
	type: 'object',
	properties: {
		url: { type: 'string' },
		providerName: { type: 'string' },
		callId: { type: 'string' },
		rid: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['url', 'providerName', 'success'],
	additionalProperties: false,
});

const cancelResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

/**
 * How every conference endpoint below starts: the call has to exist, and the caller has to be allowed near it.
 *
 * Both failures answer a bare 404, vague about which it was, so a stranger cannot learn that a call id is
 * real.
 */
const loadAccessibleConference = async (
	callId: VideoConference['_id'],
	userId: string,
): Promise<Omit<VideoConference, 'providerData'> | undefined> => {
	const call = await VideoConf.get(callId);
	if (!call || !(await Authorization.canAccessConference(call, userId))) {
		return undefined;
	}

	return call;
};

/**
 * The conference endpoints answer with one value beside `success`, so their schemas differ in a single property.
 */
const oneValueResponseSchema = <T>(name: string, value: Record<string, unknown>) =>
	ajv.compile<T>({
		type: 'object',
		properties: { [name]: value, success: { type: 'boolean', enum: [true] } },
		required: [name, 'success'],
		additionalProperties: false,
	});

const addParticipantsResponseSchema = oneValueResponseSchema<{ added: string[] }>('added', {
	type: 'array',
	items: { type: 'string' },
	description: 'Ids of the users newly added as members.',
});

const joinableResponseSchema = oneValueResponseSchema<{ calls: unknown[] }>('calls', {
	type: 'array',
	items: { type: 'object' },
	description: 'Calls running now that the caller may join.',
});

const ringResponseSchema = oneValueResponseSchema<{ rang: boolean }>('rang', {
	type: 'boolean',
	description:
		'Whether the member was rung. False when there was nothing to do — they are in the call, their phone is already ringing, or the call has ended.',
});

const shareChatResponseSchema = oneValueResponseSchema<{ rid: string }>('rid', {
	type: 'string',
	description: 'The room the conference chat now lives in.',
});

const infoResponseSchema = ajv.compile<VideoConference & { capabilities: VideoConferenceCapabilities }>({
	type: 'object',
	properties: {
		capabilities: { $ref: '#/components/schemas/VideoConferenceCapabilities' },
	},
	additionalProperties: true,
});

const listResponseSchema = ajv.compile<{ data: VideoConference[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		data: {
			type: 'array',
			items: {
				oneOf: [
					{ $ref: '#/components/schemas/IDirectVideoConference' },
					{ $ref: '#/components/schemas/IGroupVideoConference' },
					{ $ref: '#/components/schemas/ILivechatVideoConference' },
					{ $ref: '#/components/schemas/IVoIPVideoConference' },
				],
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['data', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const providersResponseSchema = ajv.compile<{ data: { key: string; label: string }[] }>({
	type: 'object',
	properties: {
		data: {
			type: 'array',
			items: {
				type: 'object',
				properties: { key: { type: 'string' }, label: { type: 'string' } },
				required: ['key', 'label'],
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['data', 'success'],
	additionalProperties: false,
});

const capabilitiesResponseSchema = ajv.compile<{ providerName: string; capabilities: VideoConferenceCapabilities }>({
	type: 'object',
	properties: {
		providerName: { type: 'string' },
		capabilities: { $ref: '#/components/schemas/VideoConferenceCapabilities' },
	},
	additionalProperties: true,
});

const backgroundEffectsResponseSchema = ajv.compile<BackgroundEffectsManifest>({
	type: 'object',
	properties: {
		runtime: { type: 'string' },
		model: { type: 'string' },
		presets: {
			type: 'array',
			items: {
				type: 'object',
				properties: { id: { type: 'string' }, path: { type: 'string' } },
				required: ['id', 'path'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['runtime', 'model', 'presets', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'video-conference.start',
	{
		summary: 'Start Video Conference',
		tags: ['Video Conference'],
		description: `Use this endpoint to begin a video call in a specific room. Rate limiting: 3 requests per 60000ms. Permission required: \`call-management\`.

In a federated room, only a user joined to the room can start a call; anyone else is refused with \`error-videoconf-federation-non-member\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Refuses a user who is not joined to a federated room with \`error-videoconf-federation-non-member\`. |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						roomId: '674eca3e43725ce31dd9a2e8',
						title: 'Test Call',
						allowRinging: true,
					},
				},
			},
			response: {
				200: {
					'Example 1': {
						value: {
							data: {
								type: 'videoconference',
								callId: '697887e3c8b0533020781a4a',
								rid: '674eca3e43725ce31dd9a2e8',
								providerName: 'googlemeet',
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
		authRequired: true,
		body: isVideoConfStartProps,
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 60000 },
		response: {
			200: startResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { roomId, title, allowRinging: requestRinging } = this.bodyParams;
		const { userId } = this;

		if (!(await hasPermissionAsync(this.user, 'call-management', roomId))) {
			return API.v1.forbidden('User does not have the permissions required for this action');
		}

		try {
			await canSendMessageAsync(roomId, {
				uid: userId,
				username: this.user.username,
				type: this.user.type ?? 'user',
			});
		} catch {
			return API.v1.forbidden('User cannot send messages in this room');
		}

		try {
			const providerName = videoConfProviders.getActiveProvider();

			if (!providerName) {
				throw new Error(availabilityErrors.NOT_ACTIVE);
			}

			const allowRinging = Boolean(requestRinging) && (await hasPermissionAsync(this.user, 'videoconf-ring-users'));

			return API.v1.success({
				data: {
					...(await VideoConf.start(userId, roomId, { title, allowRinging })),
					providerName,
				},
			});
		} catch (e) {
			// A federated room refusing the call is the answer itself, not a provider problem to diagnose.
			if (e instanceof Error && e.message.startsWith('error-videoconf-federation-')) {
				return API.v1.failure(e.message);
			}
			return API.v1.failure(await VideoConf.diagnoseProvider(userId, roomId));
		}
	},
);

API.v1.post(
	'video-conference.join',
	{
		summary: 'Join a Video Conference',
		tags: ['Video Conference'],
		description: `Join a specific video conference. Rate limiting: 2 requests per 5000ms. This endpoint also allows anonymous access for guest users.

Members of the conference can join it even without access to the conference's room, except in a federated room, where a user not joined to the room is refused with \`error-videoconf-federation-non-member\`. For providers that render the call embedded in Rocket.Chat, \`url\` is returned empty.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Refuses a user who is not joined to the room of a federated call with \`error-videoconf-federation-non-member\`. |
| 8.9.0   | Added \`callId\` and \`rid\`, and an empty \`url\` for embedded providers. |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						callId: '697887e3c8b0533020781a4a',
						state: {
							mic: true,
							cam: true,
						},
					},
				},
			},
			response: {
				200: {
					'Example 1': {
						value: {
							url: 'http://g.co/meet/RocketChat_697887e3c8b0533020781a4a',
							providerName: 'googlemeet',
							callId: '697887e3c8b0533020781a4a',
							rid: '68c8071650223764573dd2dc',
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authOrAnonRequired: true,
		body: isVideoConfJoinProps,
		rateLimiterOptions: { numRequestsAllowed: 2, intervalTimeInMS: 5000 },
		response: {
			200: joinResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { callId, state } = this.bodyParams;
		const { userId } = this;

		const call = await VideoConf.get(callId);
		// TODO: answer 404 when a conference is missing or is not the caller's
		// The params are valid — what failed is that the call does not exist, or does not belong to this caller —
		// so 400 describes the wrong thing. The endpoints added alongside this one already answer 404. This one is
		// published and clients depend on the status, so moving it belongs to the next major, with
		// `applyBreakingChanges`.
		if (!call) {
			return API.v1.failure('invalid-params');
		}

		// Non-embedded calls are joinable anonymously, as long as the room is accessible (Accounts_AllowAnonymousRead)
		// Embedded calls only work for logged in users, so `canAccessRoomIdAsync` is a fallback for older providers
		// and respects the `Accounts_AllowAnonymousRead` setting internally.
		const canAccessConference = (await VideoConf.listProviderCapabilities(call.providerName)).embedded
			? await Authorization.canAccessConference(call, userId)
			: await canAccessRoomIdAsync(call.rid, userId);

		if (!canAccessConference) {
			return API.v1.failure('invalid-params');
		}

		let url: string | undefined;

		try {
			url = await VideoConf.join(userId, callId, {
				...(state?.cam !== undefined ? { cam: state.cam } : {}),
				...(state?.mic !== undefined ? { mic: state.mic } : {}),
			});
		} catch (e) {
			// A federated room refusing the user is the answer itself, not a provider problem to diagnose.
			if (e instanceof Error && e.message.startsWith('error-videoconf-federation-')) {
				return API.v1.failure(e.message);
			}
			if (userId) {
				return API.v1.failure(await VideoConf.diagnoseProvider(userId, call.rid, call.providerName));
			}
		}

		// An embedded call renders inline and has no URL to hand back. For every other provider the URL is the
		// whole point of joining, so coming back without one is a failure.
		if (!url && !videoConfProviders.getProviderCapabilities(call.providerName)?.embedded) {
			return API.v1.failure('failed-to-get-url');
		}

		return API.v1.success({
			url: url ?? '',
			providerName: call.providerName,
			callId: call._id,
			rid: call.rid,
		});
	},
);

API.v1.post(
	'video-conference.cancel',
	{
		summary: 'Cancel Video Conference',
		tags: ['Video Conference'],
		description:
			'Cancel a specific video conference call. You can only cancel a call that is in the calling state. Rate limiting: 3 requests per 60 seconds.',
		examples: {
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'invalid-call',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isVideoConfCallIdProps,
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 60000 },
		response: {
			200: cancelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { callId } = this.bodyParams;
		const { userId } = this;

		const call = await VideoConf.get(callId);
		// TODO: answer 404 when a conference is missing or is not the caller's
		// The params are valid — what failed is that the call does not exist, or does not belong to this caller —
		// so 400 describes the wrong thing. The endpoints added alongside this one already answer 404. This one is
		// published and clients depend on the status, so moving it belongs to the next major, with
		// `applyBreakingChanges`.
		if (!call) {
			return API.v1.failure('invalid-params');
		}

		if (!(await canAccessRoomIdAsync(call.rid, userId))) {
			return API.v1.failure('invalid-params');
		}

		await VideoConf.cancel(userId, callId);
		return API.v1.success();
	},
);

API.v1.post(
	'video-conference.decline',
	{
		summary: 'Decline a Video Conference',
		tags: ['Video Conference'],
		description: `Records that you declined the call. Only your own membership is updated; the call keeps running for everyone else, and you can still join it later.

You must be a member of the conference or have access to the conference's room or discussion. In a federated room, a user who is not a member of the conference must be joined to the room, or is refused with \`error-videoconf-federation-non-member\`. Requests are limited to 10 per minute per client IP address.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Refuses a user who is neither a member of a federated conference nor joined to its room with \`error-videoconf-federation-non-member\`. |
| 8.9.0   | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						callId: '697887e3c8b0533020781a4a',
					},
				},
			},
			response: {
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isVideoConfCallIdProps,
		rateLimiterOptions: { numRequestsAllowed: 10, intervalTimeInMS: 60000 },
		response: {
			200: cancelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { callId } = this.bodyParams;

		const call = await loadAccessibleConference(callId, this.userId);
		if (!call) {
			return API.v1.notFound();
		}

		// Records the decline against the caller's own membership only. Declining is deliberately not a way to
		// end someone else's conference, so this takes no target user and never touches the call's status.
		await VideoConf.declineCall(this.userId, callId);

		return API.v1.success();
	},
);

API.v1.post(
	'video-conference.leave',
	{
		summary: 'Leave a Video Conference',
		tags: ['Video Conference'],
		description: `Records that you left the call. The conference ends when no participant is left in it.

You must be a member of the conference or have access to the conference's room or discussion. Requests are limited to 20 per minute per client IP address.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						callId: '697887e3c8b0533020781a4a',
					},
				},
			},
			response: {
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isVideoConfCallIdProps,
		// Sent when the call window closes, which a user can do repeatedly across rejoins.
		rateLimiterOptions: { numRequestsAllowed: 20, intervalTimeInMS: 60000 },
		response: {
			200: cancelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { callId } = this.bodyParams;

		const call = await loadAccessibleConference(callId, this.userId);
		if (!call) {
			return API.v1.notFound();
		}

		// Only ever marks the caller as gone. The conference ends as a consequence of nobody being left in it,
		// not because one participant asked for it — the same rule declining follows.
		await VideoConf.leaveCall(this.userId, callId);

		return API.v1.success();
	},
);

/**
 * Renews the caller's presence lease on a call.
 *
 * The counterpart of `video-conference.leave`, and what makes a lost leave survivable.
 */
API.v1.post(
	'video-conference.heartbeat',
	{
		summary: 'Renew Video Conference Presence',
		tags: ['Video Conference'],
		description: `Confirms that you are still in the call. The call window sends this request periodically. When these requests stop, for example because the client closed unexpectedly, the server records you as having left the call.

You must be a member of the conference or have access to the conference's room or discussion. Requests are limited to 20 per minute per client IP address.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						callId: '697887e3c8b0533020781a4a',
					},
				},
			},
			response: {
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isVideoConfCallIdProps,
		// Renewals are every `PRESENCE_HEARTBEAT_MS`, so twice a minute, plus one whenever the window is brought
		// back to the front. The allowance is for that: bursts of attention, not a higher steady rate.
		rateLimiterOptions: { numRequestsAllowed: 20, intervalTimeInMS: 60000 },
		response: {
			200: cancelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { callId } = this.bodyParams;

		const call = await loadAccessibleConference(callId, this.userId);
		if (!call) {
			return API.v1.notFound();
		}

		await VideoConf.renewPresence(this.userId, callId);

		return API.v1.success();
	},
);

API.v1.post(
	'video-conference.ring',
	{
		summary: 'Ring a Video Conference Member',
		tags: ['Video Conference'],
		description: `Rings a conference member who is not in the call. The response field \`rang\` is \`false\` when no ring was sent, for example because the member is already in the call, is already being rung, or the call has ended.

You must be a member of the conference or have access to the conference's room or discussion. Requests are limited to 5 per minute per client IP address.

Permission required: \`videoconf-ring-users\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						callId: '697887e3c8b0533020781a4a',
						userId: 'kP3wQz8LmNvT5rXyB',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							rang: true,
							success: true,
						},
					},
				},
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isVideoConfRingProps,
		// The same permission `video-conference.start` demands before ringing anyone — having access to a
		// conference must not be a way around it.
		permissionsRequired: ['videoconf-ring-users'],
		// Ringing again is a deliberate, repeatable act, but not one worth hammering someone with.
		rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 60000 },
		response: {
			200: ringResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { callId, userId } = this.bodyParams;

		const call = await loadAccessibleConference(callId, this.userId);
		if (!call) {
			return API.v1.notFound();
		}

		const rang = await VideoConf.ringMember(this.userId, callId, userId);

		return API.v1.success({ rang });
	},
);

API.v1.post(
	'video-conference.add-participants',
	{
		summary: 'Add Video Conference Participants',
		tags: ['Video Conference'],
		description: `Adds users as members of the conference. Membership allows a user to join the call, but does not add them to the conference's room, so they might not be able to read the call chat. Use \`video-conference.info\` to check \`chatAccess\`, and \`video-conference.share-chat\` to give members access to the chat.

The response lists the user IDs of the members that were added. Users who are already members, usernames that do not exist, and calls that have ended result in no additions.

In a federated room, only users joined to the room can be added: if any user to add is not, the whole request is refused with \`error-videoconf-federation-non-member\` and nobody is added. An invitation to the room is not enough.

You must be a member of the conference or have access to the conference's room or discussion. Requests are limited to 5 per minute per client IP address.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Refuses users who are not joined to the room of a federated call with \`error-videoconf-federation-non-member\`. |
| 8.9.0   | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						callId: '697887e3c8b0533020781a4a',
						users: ['sam.okafor', 'lee.chen'],
						ring: true,
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							added: ['kP3wQz8LmNvT5rXyB', 'Hn4tYw9QeVb2LsJxR'],
							success: true,
						},
					},
				},
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isVideoConfAddParticipantsProps,
		rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 60000 },
		response: {
			200: addParticipantsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { callId, users, ring } = this.bodyParams;

		const call = await loadAccessibleConference(callId, this.userId);
		if (!call) {
			return API.v1.notFound();
		}

		// Membership authorizes joining the call and nothing else — it puts nobody in a room.
		const added = await VideoConf.addMembers(this.userId, callId, users, {
			// Not ringing unless asked: adding someone to a call in progress is often to have them join when
			// they can, and an unrequested ring is an interruption nobody chose.
			ring: (ring ?? false) && (await hasPermissionAsync(this.user, 'videoconf-ring-users')),
		});

		return API.v1.success({ added });
	},
);

API.v1.post(
	'video-conference.rename',
	{
		summary: 'Rename a Video Conference',
		tags: ['Video Conference'],
		description: `Changes the title of an ongoing group video conference. Only the user who started the call can rename it. Otherwise, the request fails with \`error-not-allowed\`. Calls that have ended and direct calls cannot be renamed and return \`error-invalid-video-conf\`.

You must be a member of the conference or have access to the conference's room or discussion. Requests are limited to 10 per minute per client IP address.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						callId: '697887e3c8b0533020781a4a',
						title: 'Sprint planning',
					},
				},
			},
			response: {
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isVideoConfRenameProps,
		rateLimiterOptions: { numRequestsAllowed: 10, intervalTimeInMS: 60000 },
		response: {
			200: cancelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { callId, title } = this.bodyParams;

		const call = await loadAccessibleConference(callId, this.userId);
		if (!call) {
			return API.v1.notFound();
		}

		// Whether this particular user may *name* the call is the service's to decide — access only settles
		// whether they may be here at all. Its refusal travels as `error-not-allowed`, the same way every other
		// endpoint in the API lets one travel, so there is nothing here to translate.
		await VideoConf.renameCall(this.userId, callId, title);

		return API.v1.success();
	},
);

API.v1.post(
	'video-conference.share-chat',
	{
		summary: 'Share Video Conference Chat',
		tags: ['Video Conference'],
		description: `Gives the conference members who cannot read the call chat access to it, and returns the ID of the room that holds the chat afterwards. If every member already has access, the current chat room ID is returned and nothing changes. When the selected \`mode\` is not allowed, the request fails with \`error-not-allowed\`.

You must be a member of the conference or have access to the conference's room or discussion. Requests are limited to 5 per minute per client IP address.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						callId: '697887e3c8b0533020781a4a',
						mode: 'discussion',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							rid: '7Tb3XkPq9WmRzL2cN',
							success: true,
						},
					},
				},
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isVideoConfShareChatProps,
		rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 60000 },
		response: {
			200: shareChatResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { callId, mode } = this.bodyParams;

		const call = await loadAccessibleConference(callId, this.userId);
		if (!call) {
			return API.v1.notFound();
		}

		return API.v1.success({ rid: await VideoConf.shareChatWithMembers(this.userId, callId, mode) });
	},
);

API.v1.get(
	'video-conference.info',
	{
		summary: 'Get Video Conference Details',
		tags: ['Video Conference'],
		description: `Get details about a specific video conference. Rate limiting: 15 requests per 3000ms.

You must be a member of the conference or have access to the conference's room or discussion. The \`chatAccess\` object lists the members who cannot read the call chat; use \`video-conference.share-chat\` to give them access.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added \`chatAccess\` and member status fields in \`users\`. |`,
		examples: {
			query: {
				callId: '697866d5c8b053302078137a',
			},
			response: {
				200: {
					'Example 1': {
						value: {
							_id: '697866d5c8b053302078137a',
							type: 'videoconference',
							users: [
								{
									_id: 'fRv4qm8ycWHXSA7af',
									username: 'jane.doe',
									name: 'jane',
									avatarETag: null,
									ts: '2026-01-27T07:18:46.491Z',
								},
							],
							messages: {
								started: 'RdiQLFktbFxtK2XTZ',
							},
							status: 1,
							anonymousUsers: 0,
							createdAt: '2026-01-27T07:18:45.956Z',
							providerName: 'googlemeet',
							ringing: true,
							title: 'testdiscussion',
							rid: '68c8071650223764573dd2dc',
							createdBy: {
								_id: 'fRv4qm8ycWHXSA7af',
								name: 'jane',
								username: 'jane.doe',
							},
							_updatedAt: '2026-01-27T07:18:46.491Z',
							url: 'http://g.co/meet/RocketChat_697866d5c8b053302078137a',
							capabilities: {
								mic: false,
								cam: false,
								title: false,
							},
							chatAccess: {
								rid: '68c8071650223764573dd2dc',
								name: 'testdiscussion',
								type: 'c',
								membersWithoutAccess: [],
								canInvite: true,
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			callId: 'Enter the call ID.',
		},
		authRequired: true,
		query: isVideoConfInfoProps,
		rateLimiterOptions: { numRequestsAllowed: 15, intervalTimeInMS: 3000 },
		response: {
			200: infoResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { callId } = this.queryParams;

		const call = await loadAccessibleConference(callId, this.userId);
		// TODO: answer 404 when a conference is missing or is not the caller's
		// The params are valid — what failed is that the call does not exist, or does not belong to this caller —
		// so 400 describes the wrong thing. The endpoints added alongside this one already answer 404. This one is
		// published and clients depend on the status, so moving it belongs to the next major, with
		// `applyBreakingChanges`.
		if (!call) {
			return API.v1.failure('invalid-params');
		}

		// Membership grants no room access, so some members may not be able to read the chat. The conference UI
		// surfaces them and offers the remedy, which is why this ships with the conference rather than needing
		// its own round trip.
		const [capabilities, chatAccess] = await Promise.all([
			VideoConf.listProviderCapabilities(call.providerName),
			VideoConf.getChatAccess(this.userId, callId),
		]);

		return API.v1.success({
			...(call as VideoConference),
			capabilities,
			chatAccess,
		});
	},
);

API.v1.get(
	'video-conference.joinable',
	{
		summary: 'Get Joinable Video Conferences',
		tags: ['Video Conference'],
		description: `Lists the video conferences running now that you can join, including calls you are already in and calls that are ringing for you. Empty calls are not listed. Requests are limited to 30 per minute per client IP address.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							calls: [
								{
									callId: '697887e3c8b0533020781a4a',
									name: 'Sprint planning',
									createdAt: '2026-09-23T10:00:00.000Z',
									usersCount: 2,
									participants: [
										{
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'dana.reyes',
											name: 'Dana Reyes',
										},
										{
											_id: 'kP3wQz8LmNvT5rXyB',
											username: 'sam.okafor',
											name: 'Sam Okafor',
										},
									],
									joined: false,
									declined: false,
									ringingAt: '2026-09-23T10:00:02.000Z',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		// Discovery is event-driven: a per-user `video-conference` event — a ring, an arrival, a call ending —
		// is what sends a client back here. The poll behind it is a fallback for what an event cannot cover,
		// a missed message or a reconnection, so this has to tolerate a steady trickle as well as bursts.
		rateLimiterOptions: { numRequestsAllowed: 30, intervalTimeInMS: 60000 },
		response: {
			200: joinableResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		return API.v1.success({ calls: await VideoConf.listJoinableCalls(this.userId) });
	},
);

API.v1.get(
	'video-conference.list',
	{
		summary: 'Get List of Video Conferences',
		tags: ['Video Conference'],
		description: 'Use this endpoint to get the list of video calls for a specific room. Rate limiting: 3 requests per 1000ms.',
		examples: {
			query: {
				roomId: '674eca3e43725ce31dd9a2e8',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Example 1': {
						value: {
							data: [
								{
									_id: '69786d0ac8b05330207814bd',
									type: 'videoconference',
									users: [
										{
											_id: 'fRv4qm8ycWHXSA7af',
											username: 'jane.doe',
											name: 'jane',
											avatarETag: null,
											ts: '2026-01-27T07:45:14.977Z',
										},
									],
									messages: {
										started: '8AqsmsMXDePKfDbHv',
									},
									status: 1,
									anonymousUsers: 0,
									createdAt: '2026-01-27T07:45:14.533Z',
									providerName: 'googlemeet',
									ringing: true,
									title: 'ui-test',
									rid: '674eca3e43725ce31dd9a2e8',
									createdBy: {
										_id: 'fRv4qm8ycWHXSA7af',
										name: 'jane',
										username: 'jane.doe',
									},
									_updatedAt: '2026-01-27T07:45:14.977Z',
									url: 'http://g.co/meet/RocketChat_69786d0ac8b05330207814bd',
								},
								{
									_id: '6772586c8dd061cca4edc998',
									type: 'videoconference',
									users: [
										{
											_id: 'fRv4qm8ycWHXSA7af',
											username: 'jane.doe',
											name: 'jane',
											ts: '2024-12-30T08:23:11.130Z',
										},
									],
									messages: {
										started: 'sTDmP2WSH6Rwt89iw',
									},
									status: 2,
									anonymousUsers: 0,
									createdAt: '2024-12-30T08:23:08.655Z',
									providerName: 'jitsi',
									rid: '674eca3e43725ce31dd9a2e8',
									title: 'ui-test',
									createdBy: {
										_id: 'fRv4qm8ycWHXSA7af',
										name: 'jane',
										username: 'jane.doe',
									},
									_updatedAt: '2024-12-31T09:00:00.025Z',
									url: 'https://meet.jit.si/RocketChat6772586c8dd061cca4edc998',
									endedAt: '2024-12-31T09:00:00.025Z',
								},
							],
							offset: 0,
							count: 2,
							total: 2,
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
			roomId: 'Enter the room ID for which you want to view the list of video conferences. Make sure that you have access to the room.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isVideoConfListProps,
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 1000 },
		response: {
			200: listResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { roomId } = this.queryParams;
		const { userId } = this;

		const { offset, count } = await getPaginationItems(this.queryParams);

		// TODO: answer 404 when a conference is missing or is not the caller's
		// The params are valid — what failed is that the call does not exist, or does not belong to this caller —
		// so 400 describes the wrong thing. The endpoints added alongside this one already answer 404. This one is
		// published and clients depend on the status, so moving it belongs to the next major, with
		// `applyBreakingChanges`.
		if (!(await canAccessRoomIdAsync(roomId, userId))) {
			return API.v1.failure('invalid-params');
		}

		const data = await VideoConf.list(roomId, { offset, count });

		return API.v1.success(data);
	},
);

API.v1.get(
	'video-conference.providers',
	{
		summary: 'Get Video Conference Providers',
		tags: ['Video Conference'],
		description:
			'Get the list of available video conference providers in your workspace, regardless of their active status. Rate limiting: 3 requests per 1000ms.',
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							data: [
								{
									key: 'pexip',
									label: 'Pexip',
								},
								{
									key: 'googlemeet',
									label: 'GoogleMeet',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 1000 },
		response: {
			200: providersResponseSchema,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const data = await VideoConf.listProviders();

		return API.v1.success({ data });
	},
);

API.v1.get(
	'video-conference.capabilities',
	{
		summary: 'Get Video Conference Capabilities',
		tags: ['Video Conference'],
		description: `Get details on the video call capabilities, such as the name of the provider, and whether Rocket.Chat can control the microphone and camera state. This endpoint is used for the video conference system to dynamically adapt the UI based on provider capabilities, ensuring users only see controls that are actually supported by the configured video conference provider.

Rate limiting: 3 requests per 1000ms`,
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							providerName: 'googlemeet',
							capabilities: {
								mic: false,
								cam: false,
								title: false,
							},
							success: true,
						},
					},
					'Example 2': {
						value: {
							providerName: 'jitsi',
							capabilities: {
								mic: true,
								cam: true,
								title: true,
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'no-active-video-conf-provider',
						},
					},
				},
			},
		},
		authRequired: true,
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 1000 },
		response: {
			200: capabilitiesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const data = await VideoConf.listCapabilities();

		return API.v1.success(data);
	},
);

API.v1.get(
	'video-conference.backgroundEffects',
	{
		summary: 'Get Video Conference Background Effects Files',
		tags: ['Video Conference'],
		description: `Get the paths of the files the native video conference client needs to apply background effects: the segmentation runtime, the segmentation model and the preset background pictures. Each path is relative to the site's root and carries the version of the file it serves, so the files can be cached for a year.

Rate limiting: 3 requests per 1000ms`,
		examples: {
			response: {
				200: {
					runtime: 'video-conference/background-effects/runtime/0.10.14',
					model: 'video-conference/background-effects/model/0123456789abcdef/selfie_segmenter.tflite',
					presets: [
						{ id: 'dusk-light', path: 'video-conference/background-effects/presets/0123456789abcdef/dusk-light.jpg' },
						{ id: 'dusk-dark', path: 'video-conference/background-effects/presets/fedcba9876543210/dusk-dark.jpg' },
					],
					success: true,
				},
				400: {
					success: false,
					error: 'background-effects-not-available',
				},
			},
		},
		authRequired: true,
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 1000 },
		response: {
			200: backgroundEffectsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const catalogue = await getBackgroundEffectsCatalogue().catch(() => undefined);
		if (!catalogue) {
			return API.v1.failure('background-effects-not-available');
		}

		return API.v1.success(catalogue.manifest);
	},
);
