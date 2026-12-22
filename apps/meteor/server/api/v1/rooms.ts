import { FederationMatrix, ClientSafeError, Room, Team } from '@rocket.chat/core-services';
import {
	type IRoom,
	type IRoomAbacRedaction,
	type IMessage,
	type IUpload,
	type RequiredField,
	type RoomAdminFieldsType,
	isPrivateRoom,
	isPublicRoom,
	type IUser,
	type UserStatus,
} from '@rocket.chat/core-typings';
import { Messages, Rooms, Users, Uploads, Subscriptions } from '@rocket.chat/models';
import type { Notifications, RoomAvailableForTeams, RoomsMediaConfirmGroupProps, RoomsMediaConfirmProps } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	isGETRoomsNameExists,
	isRoomsAdminRoomsGetRoomProps,
	isRoomsAdminRoomsProps,
	isRoomsAutocompleteAdminRoomsPayload,
	isRoomsAutocompleteAvailableForTeamsProps,
	isRoomsAutoCompleteChannelAndPrivateProps,
	isRoomsAutocompleteChannelAndPrivateWithPaginationProps,
	isRoomsBannedUsersProps,
	isRoomsBanUserProps,
	isRoomsChangeArchivationStateProps,
	isRoomsCleanHistoryProps,
	isRoomsCreateDiscussionProps,
	isRoomsExportProps,
	isRoomsHideProps,
	isRoomsHistoryProps,
	isRoomsImagesProps,
	isRoomsInviteProps,
	isRoomsIsMemberProps,
	isRoomsJoinProps,
	isRoomsMembersOrderedByRoleProps,
	isRoomsMuteUnmuteUserProps,
	isRoomsOpenProps,
	isRoomsSaveRoomSettingsProps,
	isRoomsUnbanUserProps,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { isTruthy } from '@rocket.chat/tools';

import { MAX_MULTIPLE_UPLOADED_FILES } from '../../../lib/constants';
import { adminFields } from '../../../lib/rooms/adminFields';
import { omit } from '../../../lib/utils/omit';
import { canAccessRoomAsync, canAccessRoomIdAsync, roomAccessAttributes } from '../../lib/authorization/canAccessRoom';
import { getRoomAbacLockContext } from '../../lib/authorization/getRoomAbacLockContext';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { isABACManagedRoom, stripABACManagedFieldsForAdmin } from '../../lib/authorization/isABACManagedRoom';
import { banUserFromRoomMethod } from '../../lib/banUserFromRoom';
import { applyAirGappedRestrictionsValidation } from '../../lib/cloud/license/airGappedRestrictionsWrapper';
import * as dataExport from '../../lib/dataExport';
import { eraseRoom } from '../../lib/eraseRoom';
import { findUsersOfRoomOrderedByRole } from '../../lib/findUsersOfRoomOrderedByRole';
import { FileUpload } from '../../lib/media/file-upload';
import { loadRoomHistory, type RoomHistoryResult } from '../../lib/messages/loadRoomHistory';
import { sendMediaGroup } from '../../lib/messages/sendMediaGroup';
import { notifyOnSubscriptionChanged } from '../../lib/notifyListener';
import { openRoom } from '../../lib/openRoom';
import type { RoomRoles } from '../../lib/roles/getRoomRoles';
import { syncRolePrioritiesForRoomIfRequired } from '../../lib/rooms/syncRolePrioritiesForRoomIfRequired';
import { getUsersHiddenFrom } from '../../lib/statusVisibility/hiddenUsers';
import { unbanUserFromRoom } from '../../lib/unbanUserFromRoom';
import { createDiscussion } from '../../meteor-methods/messages/createDiscussion';
import { fileMessageDataSchema, sendFileMessage } from '../../meteor-methods/messages/sendFileMessage';
import { executeArchiveRoom } from '../../meteor-methods/rooms/archiveRoom';
import { cleanRoomHistoryMethod } from '../../meteor-methods/rooms/cleanRoomHistory';
import { executeGetRoomRoles } from '../../meteor-methods/rooms/getRoomRoles';
import { hideRoomMethod } from '../../meteor-methods/rooms/hideRoom';
import { leaveRoomMethod } from '../../meteor-methods/rooms/leaveRoom';
import { muteUserInRoom } from '../../meteor-methods/rooms/muteUserInRoom';
import { saveRoomSettings } from '../../meteor-methods/rooms/saveRoomSettings';
import { toggleFavoriteMethod } from '../../meteor-methods/rooms/toggleFavorite';
import { executeUnarchiveRoom } from '../../meteor-methods/rooms/unarchiveRoom';
import { unmuteUserInRoom } from '../../meteor-methods/rooms/unmuteUserInRoom';
import { saveNotificationSettingsMethod } from '../../meteor-methods/users/saveNotificationSettings';
import type { NotificationFieldType } from '../../meteor-methods/users/saveNotificationSettings';
import { roomsGetMethod } from '../../publications/room';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { composeRoomWithLastMessage } from '../lib/composeRoomWithLastMessage';
import { getPaginationItems } from '../lib/getPaginationItems';
import { getRoomClassificationBanner } from '../lib/getRoomClassificationBanner';
import { getUserFromParams } from '../lib/getUserFromParams';
import { MultipartUploadHandler } from '../lib/MultipartUploadHandler';
import { normalizeLegacyUfsLocation } from '../lib/normalizeLegacyUfsLocation';
import {
	findAdminRoom,
	findAdminRooms,
	findAdminRoomsAutocomplete,
	findChannelAndPrivateAutocomplete,
	findChannelAndPrivateAutocompleteWithPagination,
	findRoomsAvailableForTeams,
} from '../lib/rooms';
import { scopeAdminRoomsForAbac } from '../lib/scopeAdminRoomsForAbac';

export async function findRoomByIdOrName({
	params,
	checkedArchived = true,
}: {
	params:
		| {
				roomId?: string;
		  }
		| {
				roomName?: string;
		  };
	checkedArchived?: boolean;
}): Promise<IRoom> {
	if (
		(!('roomId' in params) && !('roomName' in params)) ||
		('roomId' in params && !params.roomId && 'roomName' in params && !(params as { roomName?: string }).roomName)
	) {
		throw new ClientSafeError('error-roomid-param-not-provided', 'The parameter "roomId" or "roomName" is required');
	}

	const projection = { ...API.v1.defaultFieldsToExclude };

	let room;
	if ('roomId' in params) {
		room = await Rooms.findOneById(params.roomId || '', { projection });
	} else if ('roomName' in params) {
		room = await Rooms.findOneByName(params.roomName || '', { projection });
	}

	if (!room) {
		throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any channel');
	}
	if (checkedArchived && room.archived) {
		throw new ClientSafeError('error-room-archived', `The channel, ${room.name}, is archived`);
	}

	return room;
}

API.v1.get(
	'rooms.nameExists',
	{
		summary: 'Check if Room Name Exists',
		tags: ['Rooms'],
		description: 'Check if the room name exists',
		examples: {
			query: {
				roomName: 'test-room',
			},
			response: {
				200: {
					Success: {
						value: {
							exists: true,
							success: true,
						},
					},
				},
				400: {
					'roomName is required': {
						value: {
							success: false,
							error: "must have required property 'roomName' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomName: 'Enter the room name that you want to check.',
		},
		authRequired: true,
		query: isGETRoomsNameExists,
		response: {
			200: ajv.compile<{ exists: boolean }>({
				type: 'object',
				properties: {
					exists: { type: 'boolean' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['exists', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { roomName } = this.queryParams;

		const room = await Rooms.findOneByName(roomName, { projection: { _id: 1 } });

		return API.v1.success({ exists: !!room });
	},
);

const roomDeleteEndpoint = API.v1.post(
	'rooms.delete',
	{
		summary: 'Delete Room',
		tags: ['Rooms'],
		description: `Delete a room from the workspace. The following permissions are required:
* \`delete-c\`: To delete a public room.
* \`delete-d\`: To delete direct messages.
* \`delete-p\`: To delete private rooms.
* \`delete-team\`: To delete a team.
* \`delete-team-channel\`: To delete a channel within a team, also requires the \`delete-c\` permission.
* \`delete-team-group\`: To delete a private channel within a team, also requires the \`delete-p\` permission.

> You can't use this endpoint to delete a team's main room. Use [Delete a Team endpoint](https://docs.rocket.chat/apidocs/delete-a-team) instead.

### Changelog
| Version | Description   |
| ------- | --------------|
| 5.4.0   | Added         |`,
		examples: {
			response: {
				400: {
					'Example 1: Missing roomId': {
						value: {
							success: false,
							error: "The 'roomId' param is required",
						},
					},
					'Example 2: Missing Permission': {
						value: {
							success: true,
							error: 'string',
						},
					},
					'Example 3: Cannot Delete Team Channel': {
						value: {
							success: false,
							error: 'Cannot delete a team channel [error-cannot-delete-team-channel]',
							errorType: 'error-cannot-delete-team-channel',
							details: {
								method: 'eraseRoom',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: ajv.compile<{ roomId: string }>({
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
					description: 'The ID of the room to delete.',
				},
			},
			required: ['roomId'],
			additionalProperties: false,
		}),
		response: {
			200: ajv.compile<void>({
				type: 'object',
				properties: {
					success: {
						type: 'boolean',
						enum: [true],
						description: 'Indicates if the request was successful.',
					},
				},
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { roomId } = this.bodyParams;

		const room = await Rooms.findOneById(roomId);

		if (!room) {
			throw new ClientSafeError('error-invalid-room', 'Invalid room', {
				method: 'eraseRoom',
			});
		}

		if (room.teamMain) {
			throw new ClientSafeError('error-cannot-delete-team-channel', 'Cannot delete a team channel', {
				method: 'eraseRoom',
			});
		}

		await eraseRoom(room, this.user);

		return API.v1.success();
	},
);

API.v1.get(
	'rooms.get',
	{
		summary: 'Get Rooms',
		tags: ['Rooms'],
		description: `Get all opened rooms (all joined public & private channels and all DMs) of the authenticated user.

### Changelog
| Version | Description   |
| ------- | --------------|
| 0.72.0  | Added         |`,
		examples: {
			query: {
				updatedSince: '2017-11-25T15:08:17.248Z',
			},
			response: {
				200: {
					Success: {
						value: {
							update: [
								{
									_id: 'GENERAL',
									ts: '2024-02-14T14:34:49.365Z',
									t: 'c',
									name: 'general',
									usernames: [],
									msgs: 55,
									usersCount: 36,
									_updatedAt: '2024-07-16T08:49:34.732Z',
									u: {
										_id: 'rocket.cat',
										username: 'rocket.cat',
										name: 'Rocket.Cat',
									},
									default: true,
									lastMessage: {
										_id: '668fc2bbffe932842327c1ff',
										t: 'discussion-created',
										rid: 'GENERAL',
										ts: '2024-07-11T11:32:11.220Z',
										msg: 'Discussion',
										u: {
											_id: '5m4hjvzCTRCqwPrD2',
											username: 'Rama',
											name: 'Raghav Ram',
										},
										groupable: false,
										drid: '668fc2bbffe932842327c1fd',
										_updatedAt: '2024-07-11T11:32:11.220Z',
									},
									lm: '2024-07-11T11:32:11.220Z',
								},
								{
									_id: 'WbYJfC5kTArcECGkpfZ3bvXC72pobjFPLJ',
									t: 'd',
									usernames: ['user2', 'user1'],
									usersCount: 2,
									msgs: 2,
									ts: '2024-07-10T13:48:14.998Z',
									uids: ['WbYJfC5kTArcECGkp', 'fZ3bvXC72pobjFPLJ'],
									default: false,
									ro: false,
									sysMes: true,
									_updatedAt: '2024-07-10T13:48:28.300Z',
									lastMessage: {
										_id: 'XHjLcN3pCe8snaoTm',
										rid: 'WbYJfC5kTArcECGkpfZ3bvXC72pobjFPLJ',
										msg: 'again',
										ts: '2024-07-10T13:48:28.262Z',
										u: {
											_id: 'fZ3bvXC72pobjFPLJ',
											username: 'user1',
											name: 'user1',
										},
										_updatedAt: '2024-07-10T13:48:28.296Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'again',
													},
												],
											},
										],
									},
									lm: '2024-07-10T13:48:28.262Z',
								},
								{
									_id: 'fZ3bvXC72pobjFPLJrocket.cat',
									t: 'd',
									usernames: ['user1', 'rocket.cat'],
									usersCount: 2,
									msgs: 15,
									ts: '2024-02-21T02:00:01.657Z',
									uids: ['fZ3bvXC72pobjFPLJ', 'rocket.cat'],
									default: false,
									ro: false,
									sysMes: true,
									_updatedAt: '2024-07-17T02:00:05.203Z',
									lastMessage: {
										rid: 'fZ3bvXC72pobjFPLJrocket.cat',
										msg: `*Update your Rocket.Chat*
New version available (6.10.0)
https://github.com/RocketChat/Rocket.Chat/releases/tag/6.10.0`,
										ts: '2024-07-17T02:00:05.161Z',
										u: {
											_id: 'rocket.cat',
											username: 'rocket.cat',
											name: 'Rocket.Cat',
										},
										_id: 'c4PzLLTy4fDSCmm4F',
										_updatedAt: '2024-07-17T02:00:05.198Z',
										urls: [
											{
												url: 'https://github.com/RocketChat/Rocket.Chat/releases/tag/6.10.0',
												meta: {},
											},
										],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'BOLD',
														value: [
															{
																type: 'PLAIN_TEXT',
																value: 'Update your Rocket.Chat',
															},
														],
													},
												],
											},
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'New version available (6.10.0)',
													},
												],
											},
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'LINK',
														value: {
															src: {
																type: 'PLAIN_TEXT',
																value: 'https://github.com/RocketChat/Rocket.Chat/releases/tag/6.10.0',
															},
															label: [
																{
																	type: 'PLAIN_TEXT',
																	value: 'https://github.com/RocketChat/Rocket.Chat/releases/tag/6.10.0',
																},
															],
														},
													},
												],
											},
										],
									},
									lm: '2024-07-17T02:00:05.161Z',
								},
							],
							remove: [],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			updatedSince:
				'A date as an ISO string. When you provide the `updatedSince` query parameter, then the update and remove in the response will contain only those updated and removed since the specified date and time.',
		},
		authRequired: true,
		response: {
			200: ajv.compile<{ update: IRoom[]; remove: IRoom[] }>({
				type: 'object',
				properties: {
					update: { type: 'array', items: { type: 'object' } }, // relaxed: IRoom composed with lastMessage
					remove: { type: 'array', items: { type: 'object' } }, // relaxed: IRoom composed with lastMessage
					success: { type: 'boolean', enum: [true] },
				},
				required: ['update', 'remove', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { updatedSince } = this.queryParams;

		let updatedSinceDate;
		if (updatedSince) {
			if (isNaN(Date.parse(updatedSince))) {
				throw new ClientSafeError('error-updatedSince-param-invalid', 'The "updatedSince" query parameter must be a valid date.');
			} else {
				updatedSinceDate = new Date(updatedSince);
			}
		}

		let result = await roomsGetMethod(this.userId, updatedSinceDate);

		if (Array.isArray(result)) {
			result = {
				update: result,
				remove: [],
			};
		}

		return API.v1.success({
			update: await Promise.all(result.update.map((room) => composeRoomWithLastMessage(room, this.userId))),
			remove: await Promise.all(result.remove.map((room) => composeRoomWithLastMessage(room, this.userId))),
		});
	},
);

const saveNotificationBodySchema = ajv.compile<{
	roomId: string;
	notifications: Record<string, string>;
}>({
	type: 'object',
	properties: {
		roomId: { type: 'string', minLength: 1 },
		notifications: {
			type: 'object',
			minProperties: 1,
			additionalProperties: { type: 'string' },
		},
	},
	required: ['roomId', 'notifications'],
	additionalProperties: false,
});

const saveNotificationResponseSchema = ajv.compile<{ success: boolean }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

const roomsSaveNotificationEndpoint = API.v1.post(
	'rooms.saveNotification',
	{
		summary: 'Set Room Notifications',
		tags: ['Rooms'],
		description: `Set the <a href='https://docs.rocket.chat/docs/room-actions#manage-room-notifications' target='_blank'>notification settings</a> of a specific room.

### Changelog
| Version | Description |
| ------- | ----------- |
|0.63.0  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: '5of4weEXaH7yncxz9',
						notifications: {
							desktopNotifications: 'all',
							disableNotifications: 0,
							emailNotifications: 'nothing',
							audioNotificationValue: 'beep',
							desktopNotificationDuration: '2',
							audioNotifications: 'all',
							unreadAlert: 'nothing',
							hideUnreadStatus: 0,
							mobilePushNotifications: 'mentions',
						},
					},
				},
			},
		},
		authRequired: true,
		body: saveNotificationBodySchema,
		response: {
			200: saveNotificationResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { roomId, notifications } = this.bodyParams;

		await Promise.all(
			Object.entries(notifications as Notifications).map(async ([notificationKey, notificationValue]) =>
				saveNotificationSettingsMethod(this.userId, roomId, notificationKey as NotificationFieldType, notificationValue),
			),
		);

		return API.v1.success({ success: true });
	},
);

const saveDraftBodySchema = ajv.compile<{ rid: IRoom['_id']; draft: string; tmid?: IMessage['_id'] }>({
	type: 'object',
	description:
		"Save the authenticated user's unsent composer text for a room, or for a thread when `tmid` is given. An empty `draft` clears it.",
	properties: {
		rid: { type: 'string', minLength: 1 },
		draft: { type: 'string' },
		tmid: { type: 'string', minLength: 1, pattern: '^[^.$]+$' },
	},
	required: ['rid', 'draft'],
	additionalProperties: false,
});

const saveDraftResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

const roomsSaveDraftEndpoint = API.v1.post(
	'rooms.saveDraft',
	{
		summary: 'Save Room Draft',
		tags: ['Rooms'],
		description: `Save or clear the authenticated user's message draft for a room or an existing thread. The user must have a subscription to the room.

To save a room draft, omit \`tmid\`. To save a thread draft, provide the ID of the thread's main message in \`tmid\`. Send an empty \`draft\` to clear the corresponding room or thread draft. The draft cannot exceed the workspace's \`Message_MaxAllowedSize\` setting.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.8.0   | Added the optional \`tmid\` parameter to save thread drafts |
| 8.5.0   | Added |`,
		examples: {
			body: {
				'Save room draft': {
					value: {
						rid: 'GENERAL',
						draft: 'Remember to share the report',
					},
				},
				'Save thread draft': {
					value: {
						rid: 'GENERAL',
						draft: 'I will check this and reply',
						tmid: '7aDSXtjMA3KPLxLjt',
					},
				},
				'Clear thread draft': {
					value: {
						rid: 'GENERAL',
						draft: '',
						tmid: '7aDSXtjMA3KPLxLjt',
					},
				},
			},
			response: {
				400: {
					'Invalid subscription': {
						value: {
							success: false,
							error: 'Invalid subscription [error-invalid-subscription]',
							errorType: 'error-invalid-subscription',
						},
					},
					'Draft exceeds maximum size': {
						value: {
							success: false,
							error: 'error-message-size-exceeded',
						},
					},
				},
			},
		},
		authRequired: true,
		body: saveDraftBodySchema,
		response: {
			200: saveDraftResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { rid, draft, tmid } = this.bodyParams;

		if (draft.length > (settings.get<number>('Message_MaxAllowedSize') ?? 0)) {
			return API.v1.failure('error-message-size-exceeded');
		}

		const subscription = await Subscriptions.updateDraftByRoomIdAndUserId(rid, this.userId, draft || undefined, tmid);
		if (!subscription) {
			throw new ClientSafeError('error-invalid-subscription', 'Invalid subscription');
		}

		void notifyOnSubscriptionChanged(subscription);

		return API.v1.success();
	},
);

API.v1.post(
	'rooms.cleanHistory',
	{
		summary: 'Clear Room History',
		tags: ['Rooms'],
		description: `Cleans up a room by removing messages from the provided time range. For details, see the <a href='https://docs.rocket.chat/docs/room-actions#prune-messages-from-a-room' target='_blank'>Prune messages from a room</a> section.

Permission required: \`clean-channel-history\`

### Changelog
| Version | Description            |
| ------- | ---------------------- |
| 9.1.0   | Added the \`ignoreDiscussionOrigin\` parameter. |
| 0.67.0  | Added fields \`limit\`, \`excludePinned\`, \`filesOnly\` and \`users\` |
| 0.64.0  | Added                  |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'roomId',
						latest: '2016-12-09T13:42:25.304Z',
						oldest: '2016-08-30T13:42:25.304Z',
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsCleanHistoryProps,
		response: {
			200: ajv.compile<{ _id: string; count: number }>({
				type: 'object',
				properties: {
					_id: { type: 'string' },
					count: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['_id', 'count', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const room = await findRoomByIdOrName({ params: this.bodyParams });
		const { _id } = room;

		if (!room || !(await canAccessRoomAsync(room, { _id: this.userId }))) {
			return API.v1.forbidden('User does not have access to the room');
		}

		const {
			latest,
			oldest,
			inclusive = false,
			limit,
			excludePinned,
			filesOnly,
			ignoreThreads,
			ignoreDiscussion,
			ignoreDiscussionOrigin,
			users,
		} = this.bodyParams;

		const count = await cleanRoomHistoryMethod(this.userId, {
			roomId: _id,
			latest: new Date(latest),
			oldest: new Date(oldest),
			inclusive,
			limit,
			excludePinned: [true, 'true', 1, '1'].includes(excludePinned ?? false),
			filesOnly: [true, 'true', 1, '1'].includes(filesOnly ?? false),
			ignoreThreads: [true, 'true', 1, '1'].includes(ignoreThreads ?? false),
			ignoreDiscussion: [true, 'true', 1, '1'].includes(ignoreDiscussion ?? false),
			ignoreDiscussionOrigin: [true, 'true', 1, '1'].includes(ignoreDiscussionOrigin ?? false),
			fromUsers: users?.filter(isTruthy) || [],
		});

		return API.v1.success({ _id, count });
	},
);

API.v1.get(
	'rooms.info',
	{
		summary: 'Get Room Information',
		tags: ['Rooms'],
		description: `Retrieves the information about the room.

Users with the \`view-room-administration\` permission can also retrieve public and private rooms they are not a member of, except private rooms managed by ABAC. Users without this permission who request a private room they are not a member of receive a \`400\` error with \`not-allowed\`.

The endpoint ignores the removed \`fields\` and \`query\` parameters and returns the full room object.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Removed the \`fields\` parameter. Users with \`view-room-administration\` can read rooms they are not a member of, except ABAC-managed rooms. |
| 9.0.0   | Added the \`classificationBanner\` and \`abacRequiredAttributes\` response fields. |
|0.72.0   | Added       |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
			},
			response: {
				200: {
					'Success': {
						value: {
							room: {
								_id: '66ed2dba40141d95f32c292b',
								fname: 'new-channel',
								_updatedAt: '2024-09-20T12:29:08.284Z',
								customFields: {},
								topic: '',
								broadcast: false,
								encrypted: false,
								name: 'new-channel',
								t: 'p',
								msgs: 3,
								usersCount: 2,
								u: {
									_id: 'C38WSSzrGd2NCjzqJ',
									username: 'test.cat',
									name: 'test.cat',
								},
								ts: '2024-09-20T08:09:30.417Z',
								ro: false,
								teamId: '66c82d78237405fc05fc1ef1',
								default: false,
								sysMes: true,
								lastMessage: {
									_id: 'xZhJfE4rmaosjHZCe',
									rid: '66ed2dba40141d95f32c292b',
									msg: 'testing',
									alias: null,
									ts: '2024-09-20T12:27:53.356Z',
									u: {
										_id: 'C38WSSzrGd2NCjzqJ',
										username: 'test.cat',
										name: 'test.cat',
									},
									_updatedAt: '2024-09-20T12:27:53.397Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'testing',
												},
											],
										},
									],
								},
								lm: '2024-09-20T12:27:53.356Z',
							},
							team: {
								_id: '66c82d78237405fc05fc1ef1',
								name: 'test-team',
								type: 0,
								roomId: '66c82d78237405fc05fc1eef',
							},
							parent: {
								_id: '66c82d78237405fc05fc1eef',
								fname: 'test-team',
								name: 'test-team',
								t: 'c',
							},
							success: true,
						},
					},
					'ABAC enforcement on': {
						value: {
							room: {
								_id: '66ed2dba40141d95f32c292c',
								fname: 'locked-room',
								_updatedAt: '2026-10-28T14:44:10.512Z',
								name: 'locked-room',
								t: 'p',
								msgs: 0,
								usersCount: 1,
								u: {
									_id: 'C38WSSzrGd2NCjzqJ',
									username: 'test.cat',
									name: 'test.cat',
								},
								ts: '2026-10-28T14:40:02.118Z',
								ro: false,
								default: false,
								sysMes: true,
							},
							abacRequiredAttributes: ['clearance'],
							success: true,
						},
					},
					'ABAC room with classification banner': {
						value: {
							room: {
								_id: '66ed2dba40141d95f32c292d',
								fname: 'navigation-control',
								_updatedAt: '2026-10-28T18:20:41.208Z',
								name: 'navigation-control',
								t: 'p',
								msgs: 0,
								usersCount: 1,
								u: {
									_id: 'C38WSSzrGd2NCjzqJ',
									username: 'test.cat',
									name: 'test.cat',
								},
								ts: '2026-10-28T18:20:40.917Z',
								ro: false,
								default: false,
								sysMes: true,
							},
							classificationBanner: {
								style: 'classic',
								uppercase: false,
								monospace: false,
								text: 'NAV CONTROL',
								segments: [
									{
										attrId: 'dept',
										text: 'NAV CONTROL',
									},
								],
								backgroundColor: '#007a33',
								color: '#FFFFFF',
							},
							success: true,
						},
					},
					'Non-ABAC room with classification banner': {
						value: {
							room: {
								_id: '66ed2dba40141d95f32c292e',
								fname: 'general-updates',
								_updatedAt: '2026-10-28T18:05:12.330Z',
								name: 'general-updates',
								t: 'c',
								msgs: 0,
								usersCount: 1,
								u: {
									_id: 'C38WSSzrGd2NCjzqJ',
									username: 'test.cat',
								},
								ts: '2026-10-28T18:05:12.104Z',
								ro: false,
								default: false,
								sysMes: true,
							},
							classificationBanner: {
								style: 'classic',
								uppercase: false,
								monospace: false,
								text: 'UNCLASSIFIED',
								segments: [],
								backgroundColor: '#1d74f5',
								color: '#FFFFFF',
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-roomid-param-not-provided]',
							errorType: 'error-roomid-param-not-provided',
						},
					},
					'Room not found': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any channel [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
					'ABAC room the caller cannot access': {
						value: {
							success: false,
							error: 'not-allowed',
							errorType: 'Not Allowed',
						},
					},
					'Private room the caller is not a member of': {
						value: {
							success: false,
							error: 'not-allowed',
							errorType: 'Not Allowed',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
		},
		authRequired: true,
		response: {
			200: ajv.compile<{ room: IRoom | null }>({
				type: 'object',
				properties: {
					room: { type: ['object', 'null'] },
					team: { type: 'object' },
					parent: { type: 'object' },
					classificationBanner: { type: 'object' },
					abacRequiredAttributes: { type: 'array', items: { type: 'string' } },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['room', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const room = await findRoomByIdOrName({ params: this.queryParams, checkedArchived: false });
		const { fields } = await this.parseJsonQuery();

		const canAccess =
			(await canAccessRoomAsync(room, { _id: this.userId })) ||
			((isPublicRoom(room) || isPrivateRoom(room)) &&
				!isABACManagedRoom(room) &&
				(await hasPermissionAsync(this.userId, 'view-room-administration')));

		if (!canAccess) {
			return API.v1.forbidden('User does not have access to the room');
		}

		const discussionParent =
			room.prid &&
			(await Rooms.findOneById<Pick<IRoom, 'name' | 'fname' | 't' | 'prid' | 'u'>>(room.prid, {
				projection: { name: 1, fname: 1, t: 1, prid: 1, u: 1 },
			}));
		const { team, parentRoom } = await Team.getRoomInfo(room);
		const parent = discussionParent || parentRoom;
		const classificationBanner = await getRoomClassificationBanner(room);
		const { enforcementOn, requiredAttributeKeys } = getRoomAbacLockContext();

		return API.v1.success({
			room: await Rooms.findOneByIdOrName(room._id, { projection: fields }),
			...(team && { team }),
			...(parent && { parent }),
			...(classificationBanner && { classificationBanner }),
			...(enforcementOn && { abacRequiredAttributes: requiredAttributeKeys }),
		});
	},
);

API.v1.post(
	'rooms.createDiscussion',
	{
		summary: 'Create Discussion',
		tags: ['Rooms'],
		description: `Creates a new discussion for the room. It requires at least one of the following permissions: \`start-discussion\` OR \`start-discussion-other-user\`, AND must be with the following setting enabled: \`Discussion_enabled\`.
The caller must be a member of the parent room. Apps are exempt from this check.

When **Force end-to-end encryption on private rooms** is enabled, you cannot create a discussion under an unencrypted private room. Make the parent room public or enable encryption on it before creating the discussion.

### Changelog
| Version | Description                                                                                   |
| ------- | --------------------------------------------------------------------------------------------- |
| 9.0.0   | Requires the caller to be a member of the parent room. Apps are exempt.                       |
| 8.8.0   | Added forced encryption checks for private-room discussions.                                      |
| 1.0.0   | Added                                                                                         |`,
		examples: {
			body: {
				Example: {
					value: {
						prid: 'GENERAL',
						t_name: 'Discussion Name',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							discussion: {
								rid: 'cgk88DHLHexwMaFWh',
								name: 'WJNEAM7W45wRYitHo',
								fname: 'Discussion Name',
								t: 'p',
								msgs: 0,
								usersCount: 0,
								u: {
									_id: 'rocketchat.internal.admin.test',
									username: 'rocketchat.internal.admin.test',
								},
								topic: 'general',
								prid: 'GENERAL',
								ts: '2019-04-03T01:35:32.271Z',
								ro: false,
								sysMes: true,
								default: false,
								_updatedAt: '2019-04-03T01:35:32.280Z',
								_id: 'cgk88DHLHexwMaFWh',
							},
							success: true,
						},
					},
				},
				400: {
					'Private room encryption is enforced': {
						value: {
							success: false,
							error:
								'Workspace policy requires all private rooms to be encrypted. To create this discussion, make the parent channel public or enable encryption on it. [error-encrypted-private-rooms-enforced-discussion]',
							errorType: 'error-encrypted-private-rooms-enforced-discussion',
						},
					},
					'Not a member of the parent room': {
						value: {
							success: false,
							error: 'You must join the room to create a discussion [error-user-not-in-room]',
							errorType: 'error-user-not-in-room',
							details: {
								method: 'DiscussionCreation',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsCreateDiscussionProps,
		response: {
			200: ajv.compile<{ discussion: IRoom }>({
				type: 'object',
				properties: {
					discussion: { type: 'object' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['discussion', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { prid, pmid, reply, t_name, users, encrypted, topic } = this.bodyParams;

		const discussion = await applyAirGappedRestrictionsValidation(() =>
			createDiscussion(this.userId, {
				prid,
				pmid,
				t_name,
				reply,
				users: users?.filter(isTruthy) || [],
				encrypted,
				topic,
			}),
		);

		return API.v1.success({ discussion });
	},
);

API.v1.get(
	'rooms.getDiscussions',
	{
		summary: 'Get Room Discussions',
		tags: ['Rooms'],
		description: `Get all <a href='https://docs.rocket.chat/docs/discussions' target='_blank'>discussions</a> of a room. 

### Changelog
| Version | Description   |
| ------- | --------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 1.0.0   | Added         |`,
		examples: {
			query: {
				roomName: 'general',
				roomId: 'dlpfuijw7ej',
				count: 50,
				offset: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							discussions: [
								{
									_id: '6514d34ea2f73c7460e18cb4',
									fname: 'test-discussion',
									_updatedAt: '2023-09-28T01:14:04.275Z',
									topic: 'general',
									prid: 'GENERAL',
									encrypted: false,
									name: 'M75nSgA3uYsnTbKRu',
									t: 'c',
									msgs: 1,
									usersCount: 1,
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									ts: '2023-09-28T01:13:50.574Z',
									ro: false,
									default: false,
									sysMes: true,
									lastMessage: {
										_id: 'pnm4kh84HfncDEZj7',
										rid: '6514d34ea2f73c7460e18cb4',
										msg: 'Hi guys , this is for SWE team',
										ts: '2023-09-28T01:14:04.119Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
										},
										_updatedAt: '2023-09-28T01:14:04.233Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'Hi guys , this is for SWE team',
													},
												],
											},
										],
									},
									lm: '2023-09-28T01:14:04.119Z',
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
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: `Sort the channels in ascending (\`1\`) or descending (\`-1\`) order. The value must be entered as a JSON object. The options are as follows:
 * \`fname\`: Sort by discussion name. For example, \`sort={"fname":1}\` (this is the default sorting mechanism).
 * \`ts\`: Sort by creation timestamp. For example, \`sort={"ts":-1}\`
 * \`usersCount\`: Sort by number of users. For example, \`sort={"usersCount":1}\``,
		},
		authRequired: true,
		response: {
			200: ajv.compile<{ discussions: IRoom[]; count: number; offset: number; total: number }>({
				type: 'object',
				properties: {
					discussions: { type: 'array', items: { type: 'object' } }, // relaxed: discussions have extra room fields
					...paginatedResponseProperties,
					success: { type: 'boolean', enum: [true] },
				},
				required: ['discussions', 'count', 'offset', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const room = await findRoomByIdOrName({ params: this.queryParams });
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		if (!room || !(await canAccessRoomAsync(room, { _id: this.userId }))) {
			return API.v1.forbidden('User does not have access to the room');
		}

		const ourQuery = { prid: room._id };

		const { cursor, totalCount } = Rooms.findPaginated(ourQuery, {
			sort: sort || { fname: 1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [discussions, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			discussions,
			count: discussions.length,
			offset,
			total,
		});
	},
);

API.v1.get(
	'rooms.images',
	{
		summary: 'Get Room Images',
		tags: ['Rooms'],
		description: 'Retrieves the images of a room that you are a member of.',
		examples: {
			query: {
				roomId: '654c9d1ca2f73c7460e1918b',
				startingFromId: '666fdecb4ac1a8e6404ededd',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							files: [
								{
									_id: '666fdecb4ac1a8e6404ededd',
									name: 'oauth-screen.png',
									size: 78441,
									type: 'image/png',
									rid: '6630e42b72f069422b1022c1',
									userId: 'yuT9xp9eEd6HqB3n8',
									store: 'GridFS:Uploads',
									_updatedAt: '2024-06-17T06:59:23.608Z',
									identify: {
										format: 'png',
										size: {
											width: 1580,
											height: 884,
										},
									},
									complete: true,
									etag: 'yvaG9cjz6YRRdMg4L',
									path: '/file-upload/666fdecb4ac1a8e6404ededd/oauth-screen.png',
									progress: 1,
									token: '1888eA0A0B',
									uploadedAt: '2024-06-17T06:59:23.602Z',
									uploading: false,
									url: 'https://pro.writing-demo.dev.rocket.chat/file-upload/666fdecb4ac1a8e6404ededd/oauth-screen.png',
									typeGroup: 'image',
								},
								{
									_id: '666fddea4ac1a8e6404eded7',
									name: '11.jpg',
									size: 83832,
									type: 'image/jpeg',
									rid: '6630e42b72f069422b1022c1',
									userId: 'yuT9xp9eEd6HqB3n8',
									store: 'GridFS:Uploads',
									_updatedAt: '2024-06-17T06:55:38.044Z',
									identify: {
										format: 'jpeg',
										size: {
											width: 839,
											height: 932,
										},
									},
									complete: true,
									etag: '3jZf7SJZFCPpf9JK8',
									path: '/file-upload/666fddea4ac1a8e6404eded7/11.jpg',
									progress: 1,
									token: '498bb849C8',
									uploadedAt: '2024-06-17T06:55:38.029Z',
									uploading: false,
									url: 'https://pro.writing-demo.dev.rocket.chat/file-upload/666fddea4ac1a8e6404eded7/11.jpg',
									typeGroup: 'image',
								},
							],
							count: 50,
							offset: 0,
							total: 2,
							success: true,
						},
					},
				},
				400: {
					'Invalid Params': {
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
			direction:
				'`older` (default) returns the starting image and the ones uploaded before it, newest first; `newer` returns the images uploaded after the starting image, oldest first.',
			roomId: 'The room ID.',
			startingFromId: 'Filter images using the file ID.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isRoomsImagesProps,
		response: {
			200: ajv.compile<{ files: IUpload[]; count: number; offset: number; total: number }>({
				type: 'object',
				properties: {
					files: { type: 'array', items: { type: 'object' } }, // relaxed: IUpload with user transform
					...paginatedResponseProperties,
					success: { type: 'boolean', enum: [true] },
				},
				required: ['files', 'count', 'offset', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const room = await Rooms.findOneById<Pick<IRoom, '_id' | 't' | 'teamId' | 'prid'>>(this.queryParams.roomId, {
			projection: { t: 1, teamId: 1, prid: 1 },
		});

		if (!room || !(await canAccessRoomAsync(room, { _id: this.userId }))) {
			return API.v1.forbidden();
		}

		const initialImage = this.queryParams.startingFromId
			? await Uploads.findOneConfirmedImageByIdAndRoomId(this.queryParams.startingFromId, room._id)
			: null;

		const { offset, count } = await getPaginationItems(this.queryParams);

		if (this.queryParams.direction === 'newer') {
			if (!initialImage?.uploadedAt) {
				return API.v1.success({ files: [], count, offset, total: 0 });
			}

			const { cursor, totalCount } = Uploads.findConfirmedImagesByRoomIdUploadedAfter(room._id, initialImage.uploadedAt, {
				skip: offset,
				limit: count,
			});
			const [files, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({ files: files.map(normalizeLegacyUfsLocation), count, offset, total });
		}

		const { cursor, totalCount } = Uploads.findConfirmedImagesByRoomId(room._id, initialImage?.uploadedAt, {
			skip: offset,
			limit: count,
		});

		const [files, total] = await Promise.all([cursor.toArray(), totalCount]);

		// If the initial image was not returned in the query, insert it as the first element of the list
		if (offset === 0 && initialImage && !files.find(({ _id }) => _id === initialImage._id)) {
			files.splice(0, 0, initialImage);
		}

		return API.v1.success({
			files: files.map(normalizeLegacyUfsLocation),
			count,
			offset,
			total,
		});
	},
);

API.v1.get(
	'rooms.adminRooms',
	{
		summary: 'Get All Room Admins',
		tags: ['Rooms'],
		description: `Retrieves all rooms and admin information.

Permission required: \`view-room-administration\`

### Changelog
| Version | Description  |
| ------- |--------------|
| 8.7.0  | Restored \`customFields\` in the response |
| 2.4.0  | Added         |`,
		examples: {
			query: {
				count: 50,
				offset: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							rooms: [
								{
									_id: '654c9d1ca2f73c7460e1918b',
									fname: 'animalGeography',
									topic: '',
									broadcast: false,
									name: 'animalGeography',
									t: 'p',
									msgs: 4,
									usersCount: 1,
									u: {
										_id: 'CkCPNcvsvCDfmWLqC',
										username: 'kim.jane',
										name: 'kim.jane',
									},
									ro: false,
									default: false,
									customFields: {
										department: 'engineering',
										priority: 'high',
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
			query: 'Accepted for compatibility; not used by this endpoint.',
			types: `The room types. The possible room types are:
 - \`d\`: Direct messages
 - \`c\`: Public channel
 - \`p\`: Private channel
 - \`discussions\`: Team or channel discussions
 - \`teams\`: Workspace teams
 - \`l\`: Livechat
 - \`v\`: Omnichannel VoIP rooms`,
			filter: 'The rooms name',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: `Sort the channels in ascending (\`1\`) or descending (\`-1\`) order. The value must be entered as a JSON object. The options are as follows:
 * \`ts\`: Sort by creation timestamp. For example, \`sort={"ts":-1}\`
 * \`usersCount\`: Sort by number of users. For example, \`sort={"usersCount":1}\`
 * \`name\`: Sort by the room name. For example, \`sort={"name":1}\``,
		},
		authRequired: true,
		query: isRoomsAdminRoomsProps,
		response: {
			200: ajv.compile<{
				rooms: Array<Pick<IRoom, RoomAdminFieldsType> & IRoomAbacRedaction>;
				count: number;
				offset: number;
				total: number;
			}>({
				type: 'object',
				properties: {
					rooms: { type: 'array', items: { type: 'object' } }, // relaxed: IRoom with admin fields + optional ABAC redaction
					...paginatedResponseProperties,
					success: { type: 'boolean', enum: [true] },
				},
				required: ['rooms', 'count', 'offset', 'total', 'success'],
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
		const { types, filter } = this.queryParams;

		return API.v1.success(
			await findAdminRooms({
				uid: this.userId,
				filter: filter || '',
				types: types ?? [],
				pagination: {
					offset,
					count,
					sort,
				},
			}),
		);
	},
);

API.v1.get(
	'rooms.autocomplete.adminRooms',
	{
		summary: 'Admin Autocomplete Room Name for Private and Public Rooms',
		tags: ['Rooms'],
		description: `List public and private rooms whose names match a given string, excluding <a href="https://docs.rocket.chat/docs/direct-messages" target="_blank">DMs</a>, and <a href="https://docs.rocket.chat/docs/omnichannel" target="_blank">omnichannel rooms</a>. This endpoint is valuable when performing search operations. Only workspace administrators can use it. Any one of the following permissions are required:
* \`view-room-administration\`
* \`can-audit\``,
		examples: {
			query: {
				selector: '{"name":"ran"}',
			},
			response: {
				200: {
					Success: {
						value: {
							items: [
								{
									_id: '664f0d815df46832f75b1877',
									fname: 'rangig',
									name: 'Ch9xkYwGHnsLe7CQR',
									t: 'c',
								},
								{
									_id: '664f0d525df46832f75b1860',
									fname: 'rancher',
									name: 'rancher',
									t: 'p',
								},
								{
									_id: '6630e94ad2226209149c67e2',
									fname: 'random',
									name: 'random',
									t: 'c',
								},
							],
							success: true,
						},
					},
				},
				400: {
					'Selector Param Required': {
						value: {
							success: false,
							error: "The 'selector' param is required",
						},
					},
				},
			},
		},
		parameterDescriptions: {
			selector: 'The term to be completed. It applies to room name and display name.',
		},
		authRequired: true,
		query: isRoomsAutocompleteAdminRoomsPayload,
		response: {
			200: ajv.compile<{ items: IRoom[] }>({
				type: 'object',
				properties: {
					items: { type: 'array', items: { type: 'object' } }, // relaxed: IRoom autocomplete subset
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

		return API.v1.success(
			await findAdminRoomsAutocomplete({
				uid: this.userId,
				selector: JSON.parse(selector),
			}),
		);
	},
);

API.v1.get(
	'rooms.adminRooms.getRoom',
	{
		summary: 'Get Admin of Room',
		tags: ['Rooms'],
		description: `Retrieves the admin of a room.

Permission required: \`view-room-administration\`

### Changelog
| Version | Description     |
| ------- | --------------- |
| 8.7.0   | Restored \`customFields\` in the response |
| 2.4.0   | Added           |`,
		examples: {
			query: {
				rid: '654c9d1ca2f73c7460e1918b',
			},
			response: {
				200: {
					Success: {
						value: {
							_id: 'ukFsHiySDhMkQyyyF',
							name: 'freightwave',
							fname: 'freightwave',
							t: 'p',
							msgs: 4,
							usersCount: 1,
							u: {
								_id: 'Gd6iymRZBK4C6wqHN',
								username: 'bruno.raymundo',
							},
							ro: false,
							default: false,
							customFields: {
								department: 'engineering',
								priority: 'high',
							},
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			rid: 'The room ID.',
		},
		authRequired: true,
		query: isRoomsAdminRoomsGetRoomProps,
		response: {
			200: ajv.compile<Pick<IRoom, RoomAdminFieldsType> & IRoomAbacRedaction>({
				allOf: [
					{ $ref: '#/components/schemas/IRoomAdmin' },
					{
						type: 'object',
						properties: {
							success: { type: 'boolean', enum: [true] },
							abacAttributesRedacted: { type: 'boolean' },
						},
						required: ['success'],
					},
				],
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { rid } = this.queryParams;
		const room = await findAdminRoom({
			uid: this.userId,
			rid: rid || '',
		});

		if (!room) {
			return API.v1.forbidden('User does not have access to the room');
		}
		return API.v1.success(room);
	},
);

API.v1.get(
	'rooms.autocomplete.channelAndPrivate',
	{
		summary: 'Autocomplete Room Name for Private and Public Rooms',
		tags: ['Rooms'],
		description:
			'List the public and private rooms whose names match a given string, excluding <a href="https://docs.rocket.chat/docs/discussions" target="_blank">discussions</a>, <a href="https://docs.rocket.chat/docs/direct-messages" target="_blank">DMs</a>, and <a href="https://docs.rocket.chat/docs/omnichannel" target="_blank">omnichannel rooms</a>. The endpoint is valuable when performing search operations. It returns only rooms that the user belongs to.',
		examples: {
			query: {
				selector: '{"name":"ran"}',
			},
			response: {
				200: {
					Success: {
						value: {
							items: [
								{
									_id: '664f0d525df46832f75b1860',
									fname: 'rancher',
									name: 'rancher',
									t: 'p',
								},
								{
									_id: '6630e94ad2226209149c67e2',
									fname: 'random',
									name: 'random',
									t: 'c',
								},
								{
									_id: '664f148f5df46832f75b18b2',
									fname: 'ranmowe',
									name: 'ranmowe',
									t: 'p',
								},
							],
							success: true,
						},
					},
				},
				400: {
					'Selector Param Required': {
						value: {
							success: false,
							error: "The 'selector' param is required",
						},
					},
				},
			},
		},
		parameterDescriptions: {
			selector: 'The term to be completed. It only applies to room name.',
		},
		authRequired: true,
		query: isRoomsAutoCompleteChannelAndPrivateProps,
		response: {
			200: ajv.compile<{ items: IRoom[] }>({
				type: 'object',
				properties: {
					items: { type: 'array', items: { type: 'object' } }, // relaxed: IRoom autocomplete subset
					success: { type: 'boolean', enum: [true] },
				},
				required: ['items', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { selector } = this.queryParams;

		return API.v1.success(
			await findChannelAndPrivateAutocomplete({
				uid: this.userId,
				selector: JSON.parse(selector),
			}),
		);
	},
);

API.v1.get(
	'rooms.autocomplete.channelAndPrivate.withPagination',
	{
		summary: 'Autocomplete Room Name With Pagination',
		tags: ['Rooms'],
		description:
			'List the public and private rooms whose names match a given string, excluding discussions, DMs, and omnichannel rooms. The endpoint is valuable when performing search operations. It returns only rooms that the user belongs to. This endpoint includes pagination query parameters.',
		examples: {
			query: {
				count: 50,
				offset: 50,
				selector: '{"name":"api"}',
			},
			response: {
				200: {
					'Example 1': {
						value: {
							items: [
								{
									_id: '66c82e1e237405fc05fc1ef4',
									fname: 'api-team',
									name: 'api-team',
									t: 'c',
								},
								{
									_id: '66c88dae237405fc05fc1f06',
									fname: 'api-team2',
									name: 'api-team2',
									t: 'p',
								},
							],
							total: 4,
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "The 'selector' param is required",
						},
					},
				},
			},
		},
		parameterDescriptions: {
			query: 'Accepted for compatibility; not used by this endpoint.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			selector: 'The search term to be completed. It only applies to the room name.',
		},
		authRequired: true,
		query: isRoomsAutocompleteChannelAndPrivateWithPaginationProps,
		response: {
			200: ajv.compile<{ items: IRoom[]; total: number }>({
				type: 'object',
				properties: {
					items: { type: 'array', items: { type: 'object' } }, // relaxed: IRoom autocomplete subset
					total: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['items', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { selector } = this.queryParams;
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		return API.v1.success(
			await findChannelAndPrivateAutocompleteWithPagination({
				uid: this.userId,
				selector: JSON.parse(selector),
				pagination: {
					offset,
					count,
					sort,
				},
			}),
		);
	},
);

API.v1.get(
	'rooms.autocomplete.availableForTeams',
	{
		summary: 'Autocomplete Room Name for Team',
		tags: ['Rooms'],
		description: 'Autocompletes room name available for conversion to team.',
		examples: {
			query: {
				name: 'data-loss-prevention',
			},
			response: {
				200: {
					'Match error': {
						value: {
							items: [
								{
									_id: 'siyr2oWQJBjQjhLwr',
									fname: 'try',
									name: 'try',
									t: 'c',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			name: 'The name of the room',
		},
		authRequired: true,
		query: isRoomsAutocompleteAvailableForTeamsProps,
		response: {
			200: ajv.compile<{ items: RoomAvailableForTeams[] }>({
				type: 'object',
				properties: {
					items: { type: 'array', items: { type: 'object' } }, // relaxed: IRoom autocomplete subset
					success: { type: 'boolean', enum: [true] },
				},
				required: ['items', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { name } = this.queryParams;

		return API.v1.success(
			await findRoomsAvailableForTeams({
				uid: this.userId,
				name,
			}),
		);
	},
);

API.v1.post(
	'rooms.saveRoomSettings',
	{
		summary: 'Save Room Settings',
		tags: ['Rooms'],
		description: `Updates the settings of an existing room.

For ABAC-managed rooms, the following guardrails apply:

- Changing \`roomAnnouncement\`, \`roomTopic\`, or \`roomDescription\` is rejected with \`error-action-not-allowed\`.
- Setting \`default: true\` on an ABAC-managed room is rejected with \`error-action-not-allowed\`.
- Changing \`roomType\` from \`p\` to \`c\` is rejected with \`error-action-not-allowed\`. The same guard applies to private rooms in ABAC-managed private teams.
- When \`roomType\` changes to \`c\` (public) and conversion is allowed, existing room ABAC attributes are cleared as part of the conversion.

Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ------------|
| 8.5.0   | Added ABAC guardrails: announcement, topic, description, default flag, and conversion to public are blocked on ABAC-managed rooms. |
| 3.13.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						rid: 'JZ8Y2dLfYhsg323Rf',
						roomName: 'Test-Save-Room',
						roomDescription: 'This is a test room.',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							rid: 'JZ8Y2dLfYhsg323Rf',
							success: true,
						},
					},
				},
				400: {
					'Invalid room': {
						value: {
							success: false,
							error: 'Invalid room [error-invalid-room]',
							errorType: 'error-invalid-room',
						},
					},
					'ABAC-managed room type conversion blocked': {
						value: {
							success: false,
							error: 'Changing an ABAC managed private room to public is not allowed [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
							details: {
								method: 'saveRoomSettings',
								action: 'Change_Room_Type',
							},
						},
					},
					'ABAC-managed room default blocked': {
						value: {
							success: false,
							error: 'Setting an ABAC managed room as default is not allowed [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
							details: {
								method: 'saveRoomSettings',
								action: 'Viewing_room_administration',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsSaveRoomSettingsProps,
		response: {
			200: ajv.compile<{ rid: string }>({
				type: 'object',
				properties: {
					rid: { type: 'string' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['rid', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { rid, ...params } = this.bodyParams;

		const result = await saveRoomSettings(this.userId, rid, params);

		return API.v1.success({ rid: result.rid });
	},
);

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

API.v1.post(
	'rooms.changeArchivationState',
	{
		summary: 'Change Room Archive State',
		tags: ['Rooms'],
		description: `Archive or unarchive a room. Permissions required:
* \`archive-room\`: To archive a room.
* \`unarchive-room\`: To unarchive a room.

### Changelog
| Version | Description      |
| ------- | ---------------- |
| 3.3.0  | Added             |`,
		examples: {
			body: {
				Example: {
					value: {
						rid: 'iu7jtPAhvEeAS5tNq',
						action: 'archive',
					},
				},
			},
			response: {
				400: {
					'Invalid Room': {
						value: {
							success: false,
							error: 'Invalid room [error-invalid-room]',
							errorType: 'error-invalid-room',
							details: {
								method: 'unarchiveRoom',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsChangeArchivationStateProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { rid, action } = this.bodyParams;

		if (action === 'archive') {
			await executeArchiveRoom(this.userId, rid);
		} else {
			await executeUnarchiveRoom(this.userId, rid);
		}

		return API.v1.success();
	},
);

API.v1.post(
	'rooms.export',
	{
		summary: 'Export Room',
		tags: ['Rooms'],
		description: `Export room messages to a file or email. When exporting to a file, the ZIP file is stored in the \`/tmp\` directory on the Rocket.Chat server, and its details are recorded in the \`rocketchat_user_data_files\` collection in MongoDB.

Permission required: \`mail-messages\`

### Changelog

| Version | Description                          |
| ------- | ------------------------------------ |
| 3.8.0   | Added                                |`,
		examples: {
			body: {
				Example: {
					value: {
						rid: 'iu7jtPAhvEeAS5tNq',
						type: 'file',
						dateFrom: '2000-01-01',
						dateTo: '2021-11-25',
						format: 'html',
						toUsers: ['test.user'],
						toEmails: ['test@test.com'],
						messages: ['yd6NBgNoiWATgDoFt', 'BoCjicj9DdYoMHHeo', 'tajMB3aX3sawFWe8W'],
						subject: 'Test Subject',
					},
				},
			},
			response: {
				400: {
					'Invalid Room ID': {
						value: {
							success: false,
							error: '[error-invalid-room]',
							errorType: 'error-invalid-room',
						},
					},
					'Invalid Format': {
						value: {
							success: false,
							error: '[error-invalid-format]',
							errorType: 'error-invalid-format',
						},
					},
					'Invalid Params': {
						value: {
							success: false,
							error: '[error-invalid-params]',
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsExportProps,
		response: {
			200: ajv.compile<void | { missing: string[] }>({
				type: 'object',
				properties: {
					success: { type: 'boolean', enum: [true] },
					missing: { type: 'array', items: { type: 'string' } },
				},
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { rid, type } = this.bodyParams;

		if (!(await hasPermissionAsync(this.user, 'mail-messages', rid))) {
			throw new ClientSafeError('error-action-not-allowed', 'Mailing is not allowed');
		}

		const room = await Rooms.findOneById(rid);
		if (!room) {
			throw new ClientSafeError('error-invalid-room');
		}

		const user = await Users.findOneById(this.userId);

		if (!user || !(await canAccessRoomAsync(room, user))) {
			throw new ClientSafeError('error-not-allowed', 'Not Allowed');
		}

		if (type === 'file') {
			const { dateFrom, dateTo } = this.bodyParams;
			const { format } = this.bodyParams;

			const convertedDateFrom = dateFrom ? new Date(dateFrom) : new Date(0);
			const convertedDateTo = dateTo ? new Date(dateTo) : new Date();
			convertedDateTo.setDate(convertedDateTo.getDate() + 1);

			if (convertedDateFrom > convertedDateTo) {
				throw new ClientSafeError('error-invalid-dates', 'From date cannot be after To date');
			}

			void dataExport.sendFile(
				{
					rid,
					format,
					dateFrom: convertedDateFrom,
					dateTo: convertedDateTo,
				},
				user,
			);
			return API.v1.success();
		}

		if (type === 'email') {
			const { toUsers, toEmails, subject, messages } = this.bodyParams;

			if ((!toUsers || toUsers.length === 0) && (!toEmails || toEmails.length === 0)) {
				throw new ClientSafeError('error-invalid-recipient');
			}

			const result = await dataExport.sendViaEmail(
				{
					rid,
					toUsers: (toUsers as string[]) || [],
					toEmails: toEmails || [],
					subject: subject || '',
					messages: messages || [],
					language: user.language || 'en',
				},
				user,
			);

			return API.v1.success(result);
		}

		return API.v1.failure();
	},
);

API.v1.get(
	'rooms.isMember',
	{
		summary: 'Check Room Member',
		tags: ['Rooms'],
		description:
			'Use this endpoint to check whether or not a user is a member of a specific room. If the user is not a member of the room, an error response (`error-user-not-found`) is returned. You can only get the results for the rooms that you are a member of. Otherwise, you get a forbidden error response.',
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							isMember: true,
							success: true,
						},
					},
				},
				400: {
					'User not available in room': {
						value: {
							success: false,
							error: 'error-user-not-found',
						},
					},
					'Missing user ID parameter': {
						value: {
							success: false,
							error: `must have required property 'userId'
 must have required property 'username'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			username: 'Username of the user to check; an alternative to `userId`.',
			roomId: 'Enter the room ID in which you want to check for the user.',
			userId:
				'Enter the user ID that you want to check. Alternatively, you can use the `username` parameter and provide the user name instead of the user ID.',
		},
		authRequired: true,
		query: isRoomsIsMemberProps,
		response: {
			200: ajv.compile<{ isMember: boolean }>({
				type: 'object',
				properties: {
					isMember: { type: 'boolean' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['isMember', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { roomId } = this.queryParams;
		const usernameOrUserId = 'userId' in this.queryParams ? this.queryParams.userId : this.queryParams.username;
		const [room, user] = await Promise.all([
			findRoomByIdOrName({
				params: { roomId },
			}),
			Users.findOneByIdOrUsername(usernameOrUserId),
		]);

		if (!user?._id) {
			return API.v1.failure('error-user-not-found');
		}

		if (await canAccessRoomAsync(room, { _id: this.user._id })) {
			return API.v1.success({
				isMember: (await Subscriptions.countByRoomIdAndUserId(room._id, user._id)) > 0,
			});
		}
		return API.v1.forbidden();
	},
);

API.v1.get(
	'rooms.membersOrderedByRole',
	{
		summary: 'Get Room Members Ordered by Role',
		tags: ['Rooms'],
		description: `Get room members ordered by their roles. This endpoint sorts the members according to their role in the room in the order \`Owners\` > \`Moderators\` > all other members. This can be reversed using the query paramter \`sort={"rolePriority":-1}\`. You need not be a member of the room.

If the room is a broadcast room, you need the \`view-broadcast-member-list\` permission to view the room members.

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Returns \`403\` instead of \`401\` when the caller is not authorized.       |
| 7.3.0   | Added       |`,
		examples: {
			query: {
				roomId: '66cd971f6fcbb8e8b3cf8e69',
				roomName: 'test-team',
				filter: 'user',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Example 1': {
						value: {
							members: [
								{
									_id: 'C38WSSzrGd2NCjzqJ',
									username: 'test.cat',
									status: 'online',
									_updatedAt: '2025-01-22T07:49:47.830Z',
									name: 'test.cat',
									roles: ['owner'],
								},
								{
									_id: 'P2dgWPPw5veigwcdK',
									status: 'offline',
									_updatedAt: '2025-01-22T07:13:19.734Z',
									name: 'Fun Smith',
									username: 'fun.smith',
									roles: ['moderator'],
								},
								{
									_id: 'CNmyTxexxauJ4wrTW',
									username: 'agent1',
									status: 'offline',
									_updatedAt: '2025-01-22T07:32:57.238Z',
									name: 'agent1',
								},
								{
									_id: 'FSA63o85Poa2EQvAH',
									status: 'offline',
									name: 'cat kate',
									username: 'cat.kate',
									_updatedAt: '2025-01-22T08:04:12.251Z',
									roles: ['leader'],
								},
							],
							count: 4,
							offset: 0,
							total: 4,
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: `must have required property 'roomId'
 must have required property 'roomName'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomId: 'Enter the room ID.',
			roomName: 'Instead of using the room ID, you can enter the room name.',
			filter: 'Filter the results by using the text that you want to view.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: `Sort the rooms in ascending (\`1\`) or descending (\`-1\`) order. The value must be entered as a JSON string. The options are as follows:
 * \`rolePriority\`: Sort by priority of role (\`Owners\` > \`Moderators\` > all other members). For example, \`sort={"rolePriority":-1}\`
 * \`username\`: Sort by usernames. For example, \`sort={"username":-1}\``,
			status: 'Enter the user status for which you want the results. For example, `online`, `away`, `offline`.',
		},
		authRequired: true,
		query: isRoomsMembersOrderedByRoleProps,
		response: {
			200: ajv.compile<{ members: IUser[]; count: number; offset: number; total: number }>({
				type: 'object',
				properties: {
					members: { type: 'array', items: { type: 'object' } }, // relaxed: projected IUser with role priority
					...paginatedResponseProperties,
					success: { type: 'boolean', enum: [true] },
				},
				required: ['members', 'count', 'offset', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const findResult = await findRoomByIdOrName({
			params: this.queryParams,
			checkedArchived: false,
		});

		if (!(await canAccessRoomAsync(findResult, this.user))) {
			return API.v1.notFound('The required "roomId" or "roomName" param provided does not match any room');
		}

		if (!isPublicRoom(findResult) && !isPrivateRoom(findResult)) {
			return API.v1.failure('error-room-type-not-supported');
		}

		if (findResult.broadcast && !(await hasPermissionAsync(this.user, 'view-broadcast-member-list', findResult._id))) {
			return API.v1.forbidden();
		}

		// Ensures that role priorities for the specified room are synchronized correctly.
		// This function acts as a soft migration. If the `roomRolePriorities` field
		// for the room has already been created and is up-to-date, no updates will be performed.
		// If not, it will synchronize the role priorities of the users of the room.
		await syncRolePrioritiesForRoomIfRequired(findResult._id);

		const { offset: skip, count: limit } = await getPaginationItems(this.queryParams);
		const { sort = {} } = await this.parseJsonQuery();

		const { status, filter } = this.queryParams;

		const { members, total } = await findUsersOfRoomOrderedByRole({
			rid: findResult._id,
			...(status && { status: status as UserStatus[] }),
			hidden: await getUsersHiddenFrom(this.userId),
			skip,
			limit,
			filter,
			sort,
		});

		return API.v1.success({
			members,
			count: members.length,
			offset: skip,
			total,
		});
	},
);

API.v1.post(
	'rooms.muteUser',
	{
		summary: 'Mute User in Room',
		tags: ['Rooms'],
		description: `Mute a particular user in a room. Permission required: \`mute-user\`. The room becomes read-only for the muted user. They can still view messages but cannot send any until unmuted.

### Changelog

| Version | Description                          |
| ------- | ------------------------------------ |
| 6.8.0   | Added                                |`,
		examples: {
			response: {
				400: {
					'Invalid User': {
						value: {
							success: false,
							error: 'The required "userId" or "username" param provided does not match any users [error-invalid-user]',
							errorType: 'error-invalid-user',
						},
					},
					'Invalid Params': {
						value: {
							success: false,
							error: `must have required property 'userId'
 must have required property 'username'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsMuteUnmuteUserProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const user = await getUserFromParams(this.bodyParams);

		if (!user.username) {
			return API.v1.failure('Invalid user');
		}

		await muteUserInRoom(this.userId, { rid: this.bodyParams.roomId, username: user.username });

		return API.v1.success();
	},
);

API.v1.post(
	'rooms.unmuteUser',
	{
		summary: 'Unmute User in Room',
		tags: ['Rooms'],
		description: `Unmute a particular user in a room. Permission required: \`mute-user\`

### Changelog

| Version | Description                          |
| ------- | ------------------------------------ |
| 6.8.0   | Added                                |`,
		examples: {
			response: {
				400: {
					'Invalid User': {
						value: {
							success: false,
							error: 'The required "userId" or "username" param provided does not match any users [error-invalid-user]',
							errorType: 'error-invalid-user',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: `must have required property 'userId'
 must have required property 'username'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsMuteUnmuteUserProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const user = await getUserFromParams(this.bodyParams);

		if (!user.username) {
			return API.v1.failure('Invalid user');
		}

		await unmuteUserInRoom(this.userId, { rid: this.bodyParams.roomId, username: user.username });

		return API.v1.success();
	},
);

API.v1.post(
	'rooms.open',
	{
		summary: 'Open a Room',
		tags: ['Rooms'],
		description: `Marks a room as "open" for the user, i.e. removes it from the
user's list of hidden rooms and puts it back in the sidebar.`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'GENERAL',
					},
				},
			},
			response: {
				400: {
					'Missing roomId': {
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
		body: isRoomsOpenProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { roomId } = this.bodyParams;

		await openRoom(this.userId, roomId);

		return API.v1.success();
	},
);

API.v1.post(
	'rooms.join',
	{
		summary: 'Join a Room',
		tags: ['Rooms'],
		description: `Join a room of any type, including public channels, private groups, and discussions. Unlike the <a href='https://docs.rocket.chat/apidocs/join-a-channel' target='_blank'>channels.join</a> endpoint, which only joins public channels, this endpoint applies to all kinds of rooms. 

### Changelog
| Version      | Description |
| ------------ | ----------- |
| 8.6.0   | Added       |`,
		examples: {
			body: {
				'Join by room ID': {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						joinCode: '1234',
					},
				},
				'Join by room name': {
					value: {
						roomName: 'general',
					},
				},
			},
			response: {
				200: {
					Example: {
						value: {
							room: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'general',
								fname: 'general',
								t: 'c',
								msgs: 8,
								usersCount: 2,
								u: {
									_id: 'rocketchat.internal.admin.test',
									username: 'rocketchat.internal.admin.test',
								},
								ts: '2026-01-16T12:00:04.783Z',
								ro: false,
								sysMes: true,
								default: true,
								_updatedAt: '2026-01-16T12:06:30.426Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Invalid params': {
						value: {
							success: false,
							error: "Match error: Missing key 'roomId'",
							errorType: 'error-invalid-params',
						},
					},
					'Room not found': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any channel [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsJoinProps,
		response: {
			200: ajv.compile<{ room: IRoom }>({
				type: 'object',
				properties: {
					room: { type: 'object' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['room', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { joinCode, ...params } = this.bodyParams;
		const room = await findRoomByIdOrName({ params });

		await Room.join({ room, user: this.user, joinCode });

		return API.v1.success({
			room: await findRoomByIdOrName({ params }),
		});
	},
);

API.v1.post(
	'rooms.hide',
	{
		summary: 'Hide Room',
		tags: ['Rooms'],
		description: `Hide rooms without restrictions based on type. You can only hide a room if you have access to it.

### Changelog

| Version | Description                          |
| ------- | ------------------------------------ |
|9.0.0   | Returns \`403\` instead of \`401\` when the caller is not authorized.       |
| 7.4.0   | Added                                |`,
		examples: {
			body: {
				'Request body with roomId': {
					value: {
						roomId: '6759dea438288929cff551c',
					},
				},
			},
			response: {
				200: {
					'Example 1': {
						value: {
							success: true,
						},
					},
				},
				400: {
					'Error due to missing roomId': {
						value: {
							success: false,
							error: "must have required property 'roomId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Room already hidden error': {
						value: {
							success: false,
							error: 'error-room-already-hidden',
						},
					},
				},
				403: {
					Forbidden: {
						value: {
							success: false,
							error: 'forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isRoomsHideProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { roomId } = this.bodyParams;

		if (!(await canAccessRoomIdAsync(roomId, this.userId))) {
			return API.v1.forbidden();
		}

		const user = await Users.findOneById(this.userId, { projection: { _id: 1 } });

		if (!user) {
			return API.v1.failure('error-invalid-user');
		}

		const modCount = await hideRoomMethod(this.userId, roomId);

		if (!modCount) {
			return API.v1.failure('error-room-already-hidden');
		}

		return API.v1.success();
	},
);

type RoomsFavorite =
	| {
			roomId: string;
			favorite: boolean;
	  }
	| {
			roomName: string;
			favorite: boolean;
	  };

type RoomsLeave =
	| {
			roomId: string;
	  }
	| {
			roomName: string;
	  };

const isRoomGetRolesPropsSchema = {
	type: 'object',
	properties: {
		rid: { type: 'string' },
	},
	additionalProperties: false,
	required: ['rid'],
};

const RoomsFavoriteSchema = {
	anyOf: [
		{
			type: 'object',
			properties: {
				favorite: { type: 'boolean' },
				roomName: { type: 'string' },
			},
			required: ['roomName', 'favorite'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				favorite: { type: 'boolean' },
				roomId: { type: 'string' },
			},
			required: ['roomId', 'favorite'],
			additionalProperties: false,
		},
	],
};

const isRoomsLeavePropsSchema = {
	anyOf: [
		{
			type: 'object',
			properties: {
				roomId: { type: 'string' },
			},
			required: ['roomId'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				roomName: { type: 'string' },
			},
			required: ['roomName'],
			additionalProperties: false,
		},
	],
};

const isRoomsFavoriteProps = ajv.compile<RoomsFavorite>(RoomsFavoriteSchema);
const isRoomsLeaveProps = ajv.compile<RoomsLeave>(isRoomsLeavePropsSchema);
const roomsBannedUsersResponseSchema = ajv.compile<{
	success: true;
	bannedUsers: RequiredField<Pick<IUser, '_id' | 'username' | 'name'>, '_id' | 'username'>[];
	count: number;
	offset: number;
	total: number;
}>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		bannedUsers: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					username: { type: 'string' },
					name: { type: 'string' },
				},
				required: ['_id', 'username'],
				additionalProperties: false,
			},
		},
		...paginatedResponseProperties,
	},
	required: ['success', 'bannedUsers', 'count', 'offset', 'total'],
	additionalProperties: false,
});

const roomsHistoryResponseSchema = ajv.compile<RoomHistoryResult>({
	type: 'object',
	properties: {
		messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
		cursor: {
			type: 'object',
			properties: {
				next: { type: 'string', nullable: true },
				previous: { type: 'string', nullable: true },
			},
			required: ['next', 'previous'],
			additionalProperties: false,
		},
		firstUnread: { $ref: '#/components/schemas/IMessage' },
		unreadNotLoaded: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['messages', 'cursor', 'success'],
	additionalProperties: false,
});

const mediaErrors = {
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
	429: validateInternalErrorResponse,
};
const mediaUploadSchema = {
	type: 'object',
	properties: { file: { type: 'string', contentMediaType: 'application/octet-stream' }, content: { type: 'string' } },
};
const mediaUploadBody = ajv.compile<{ file: File }>(mediaUploadSchema);
const mediaUploadResponse = ajv.compile<{ file: { _id: string; url?: string } }>({
	type: 'object',
	properties: {
		success: { const: true },
		file: {
			type: 'object',
			properties: { _id: { type: 'string' }, url: { type: 'string' } },
			required: ['_id'],
			additionalProperties: false,
		},
	},
	required: ['success', 'file'],
	additionalProperties: false,
});
const mediaConfirmBody = ajv.compile<RoomsMediaConfirmProps>({
	...fileMessageDataSchema,
	properties: {
		...fileMessageDataSchema.properties,
		description: { type: 'string' },
		fileName: { type: 'string' },
		fileContent: { type: 'object' },
	},
});
const mediaConfirmResponse = ajv.compile<{ message: IMessage | null }>({
	type: 'object',
	properties: { success: { const: true }, message: { anyOf: [{ $ref: '#/components/schemas/IMessage' }, { type: 'null' }] } },
	required: ['success', 'message'],
	additionalProperties: false,
});

const mediaConfirmGroupBody = ajv.compile<RoomsMediaConfirmGroupProps>({
	type: 'object',
	properties: {
		mediaGroupType: { type: 'string', enum: ['album', 'files'] },
		msg: fileMessageDataSchema.properties.msg,
		tmid: fileMessageDataSchema.properties.tmid,
		t: { type: 'string', enum: ['e2e'] },
		content: fileMessageDataSchema.properties.content,
		files: {
			type: 'array',
			minItems: 2,
			maxItems: MAX_MULTIPLE_UPLOADED_FILES,
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					fileName: { type: 'string' },
					description: { type: 'string' },
					content: fileMessageDataSchema.properties.content,
					fileContent: fileMessageDataSchema.properties.content,
				},
				required: ['_id'],
				additionalProperties: false,
			},
		},
	},
	required: ['mediaGroupType', 'files'],
	additionalProperties: false,
});
const mediaConfirmGroupResponse = ajv.compile<{ message: IMessage; files: IMessage[] }>({
	type: 'object',
	properties: {
		success: { const: true },
		message: { $ref: '#/components/schemas/IMessage' },
		files: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
	},
	required: ['success', 'message', 'files'],
	additionalProperties: false,
});

export const roomEndpoints = API.v1
	.post(
		'rooms.media/:rid',
		{
			summary: 'Upload Media Files to a Room',
			tags: ['Rooms'],
			examples: {
				params: {
					rid: '674eca3e43725ce31dd9a2e8',
				},
				response: {
					200: {
						Example: {
							value: {
								file: {
									_id: '67109d6c25682c7469486008',
									url: '/file-upload/67109d6c25682c7469486008/Screenshot%202024-10-15%20at%2010.17.39.png',
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				rid: 'The ID of the room where the file will be uploaded.',
			},
			authRequired: true,
			description: 'Attach a file to a room using a required multipart file field and optional content metadata.',
			bodyContentType: 'multipart/form-data',
			bodySchema: { ...mediaUploadSchema, required: ['file'] },
			body: mediaUploadBody,
			response: { 200: mediaUploadResponse, ...mediaErrors },
		},
		async function action() {
			if (!(await canAccessRoomIdAsync(this.urlParams.rid, this.userId))) {
				return API.v1.forbidden();
			}

			const { file, fields } = await MultipartUploadHandler.parseRequest(this.incoming, {
				field: 'file',
				maxSize: settings.get<number>('FileUpload_MaxFileSize'),
			});

			if (!file) {
				throw new ClientSafeError('error-no-file-uploaded', 'No file was uploaded');
			}

			const expiresAt = new Date();
			expiresAt.setHours(expiresAt.getHours() + 24);

			let content;

			if (fields.content) {
				try {
					content = JSON.parse(fields.content);
				} catch (e) {
					console.error(e);
					throw new ClientSafeError('invalid-field-content');
				}
			}

			const details = {
				name: file.filename,
				size: file.size,
				type: file.mimetype,
				rid: this.urlParams.rid,
				userId: this.userId,
				content,
				expiresAt,
			};

			// TODO: In the future, we should isolate file receival from storage and post-processing.
			const fileStore = FileUpload.getStore('Uploads');
			const uploadedFile = await fileStore.insert(details, file.tempFilePath);

			await Uploads.updateFileComplete(uploadedFile._id, this.userId, omit(uploadedFile, '_id'));

			return API.v1.success({
				file: {
					_id: uploadedFile._id,
					url: uploadedFile.path,
				},
			});
		},
	)
	.post(
		'rooms.mediaConfirm/:rid/:fileId',
		{
			summary: 'Send Uploaded File to a Room',
			tags: ['Rooms'],
			description: `Use this endpoint to send an uploaded file to a room. You can use this endpoint only after calling the <a href='https://docs.rocket.chat/apidocs/upload-media-files-to-a-room' target='_blank'>Upload Media Files to a Room</a> endpoint and getting the file ID.

Call it within 24 hours of the upload, using the same user account and room that uploaded the file. Otherwise, the request fails with \`invalid-file\`.

To send files together as one message, use the \`Send Uploaded Files to a Room as a Group\` endpoint.`,
			examples: {
				params: {
					rid: '66cd971f6fcbb8e8b3cf8e69',
					fileId: '69424442ddfe6ceaf280f93f',
				},
				body: {
					Example: {
						value: {
							alias: 'test',
							avatar: 'https://picsum.photos/200',
							description: 'file upload description parameter',
							groupable: false,
							msg: 'file upload message parameter',
							customFields: '{"priority": "low"}',
							emoji: ':one:',
							tmid: 'ZSnsznbWKqppnRny5',
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								message: {
									_id: '2ZABtFgt89fYYSw3Q',
									rid: 'GENERAL',
									ts: '2025-12-17T05:49:55.825Z',
									msg: '',
									file: {
										_id: '69424442ddfe6ceaf280f93f',
										name: '44.jpg',
										type: 'image/jpeg',
										size: 71224,
										format: 'jpeg',
									},
									files: [
										{
											_id: '69424442ddfe6ceaf280f93f',
											name: '44.jpg',
											type: 'image/jpeg',
											size: 71224,
											format: 'jpeg',
										},
										{
											_id: '69424483ddfe6ceaf280f941',
											name: 'thumb-44.jpg',
											type: 'image/jpeg',
											size: 13473,
											format: 'jpeg',
										},
									],
									attachments: [
										{
											title: '44.jpg',
											title_link: '/file-upload/69424442ddfe6ceaf280f93f/44.jpg',
											title_link_download: true,
											image_dimensions: {
												width: 368,
												height: 360,
											},
											image_preview: '/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQgsW+OGY6OKR5o3hGJfr6n3n5JkvPdSpXal1BmuoReom//Z',
											image_url: '/file-upload/69424483ddfe6ceaf280f941/44.jpg',
											image_type: 'image/jpeg',
											image_size: 71224,
											type: 'file',
										},
									],
									u: {
										_id: 'C38WSSzrGd2NCjzqJ',
										username: 'test.cat',
										name: 'test cat',
									},
									_updatedAt: '2025-12-17T05:49:55.959Z',
									urls: [],
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: '[invalid-file]',
								errorType: 'invalid-file',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				rid: 'The ID of the room where the file will be sent.',
				fileId:
					"The file ID you get from the <a href='https://docs.rocket.chat/apidocs/upload-media-files-to-a-room' target='_blank'>Upload Files to a Room</a> endpoint.",
			},
			authRequired: true,
			body: mediaConfirmBody,
			response: { 200: mediaConfirmResponse, ...mediaErrors },
		},
		async function action() {
			if (!(await canAccessRoomIdAsync(this.urlParams.rid, this.userId))) {
				return API.v1.forbidden();
			}

			const file = await Uploads.findOneByIdAndUserIdAndRoomId(this.urlParams.fileId, this.userId, this.urlParams.rid);

			if (!file) {
				throw new ClientSafeError('invalid-file');
			}

			if ((this.bodyParams.description?.length ?? 0) > settings.get<number>('Message_MaxAllowedSize')) {
				throw new ClientSafeError('error-message-size-exceeded');
			}

			file.description = this.bodyParams.description;
			delete this.bodyParams.description;

			if (this.bodyParams.fileName) {
				file.name = this.bodyParams.fileName;
				delete this.bodyParams.fileName;
			}

			if (this.bodyParams.fileContent) {
				file.content = this.bodyParams.fileContent;
				delete this.bodyParams.fileContent;
			}

			await applyAirGappedRestrictionsValidation(() =>
				sendFileMessage(this.userId, { roomId: this.urlParams.rid, file, msgData: this.bodyParams }),
			);

			await Uploads.confirmTemporaryFile(this.urlParams.fileId, this.userId);

			const message = await Messages.getMessageByFileIdAndUsername(file._id, this.userId);

			return API.v1.success({
				message,
			});
		},
	)
	.post(
		'rooms.mediaConfirmGroup/:rid',
		{
			summary: 'Send Uploaded Files to a Room as a Group',
			tags: ['Rooms'],
			description: `Use this endpoint to send 2 to ${MAX_MULTIPLE_UPLOADED_FILES} uploaded files together. You can use it only after calling the <a href='https://docs.rocket.chat/apidocs/upload-media-files-to-a-room' target='_blank'>Upload Media Files to a Room</a> endpoint for each file. The same limits of time, user and room apply: if any file is not valid, the request fails with \`invalid-file\` and nothing is sent.

It creates a main message, with the text in \`msg\` if there is any, and then one message for each file. The main message has a \`mediaGroupType\`: \`album\` to show the files as images, or \`files\` to show them as a list. Each file message has the ID of the main message in \`mediaGroupId\`. Deleting the main message deletes the files.

The \`files\` in the response has only the messages that were sent, which can be fewer than requested if one fails while it is saved.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added       |`,
			examples: {
				params: { rid: '66cd971f6fcbb8e8b3cf8e69' },
				body: {
					Example: {
						value: {
							mediaGroupType: 'album',
							msg: 'Team offsite',
							files: [
								{ _id: '69424442ddfe6ceaf280f93f', fileName: 'beach.jpg' },
								{ _id: '69424442ddfe6ceaf280f940', description: 'The team at dinner' },
							],
						},
					},
				},
			},
			parameterDescriptions: {
				rid: 'The ID of the room where the files will be sent.',
			},
			authRequired: true,
			body: mediaConfirmGroupBody,
			response: { 200: mediaConfirmGroupResponse, ...mediaErrors },
		},
		async function action() {
			if (!(await canAccessRoomIdAsync(this.urlParams.rid, this.userId))) {
				return API.v1.forbidden();
			}

			return API.v1.success(
				await applyAirGappedRestrictionsValidation(() => sendMediaGroup(this.user, this.urlParams.rid, this.bodyParams)),
			);
		},
	)
	.get(
		'rooms.roles',
		{
			summary: 'Get Room Roles',
			tags: ['Rooms'],
			description: `Get the list of roles in a specific room. This endpoint returns users with the \`Owner\`, \`Leader\`, and \`Moderator\` room roles. You can refer to the <a href='https://docs.rocket.chat/docs/roles-in-rocketchat' target='_blank'>Roles user guide</a> for more details on roles in Rocket.Chat.

### Changelog
| Version | Description                          |
| ------- | ------------------------------------ |
| 7.10.0   | Added                               |`,
			examples: {
				query: {
					rid: '658282732dd9f928ad989e98',
				},
				response: {
					200: {
						'Example 1': {
							value: {
								roles: [
									{
										_id: '668c75b2b319fc80bf0ed3a1',
										rid: '658282732dd9f928ad989e98',
										u: {
											_id: 'P2dgWPPw5veigwcdK',
											username: 'jane.doe',
											name: 'Jane Doe',
										},
										roles: ['moderator'],
									},
									{
										_id: '6819edfa30c9c71254e45d18',
										rid: '658282732dd9f928ad989e98',
										u: {
											_id: '74HrDgvTTxT56o8R8',
											username: 'mary.shelley',
											name: 'Mary Shelley',
										},
										roles: ['leader'],
									},
									{
										_id: '668c7717b319fc80bf0ed3b0',
										rid: '658282732dd9f928ad989e98',
										u: {
											_id: 'qHWhoJwwgk4bwcoNq',
											username: 'test.user',
										},
										roles: ['moderator'],
									},
									{
										_id: '6690c37ab319fc80bf0ed407',
										rid: '658282732dd9f928ad989e98',
										u: {
											_id: 'C38WSSzrGd2NCjzqJ',
											username: 'test.cat',
										},
										roles: ['owner'],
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
								errorType: 'error-invalid-params',
								error: "must have required property 'rid'",
							},
						},
					},
				},
			},
			parameterDescriptions: {
				rid: 'Enter the room ID for which you want to view the room roles.',
			},
			authRequired: true,
			query: ajvQuery.compile<{
				rid: string;
			}>(isRoomGetRolesPropsSchema),
			response: {
				200: ajv.compile<{
					roles: RoomRoles[];
				}>({
					type: 'object',
					properties: {
						roles: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									rid: { type: 'string' },
									u: {
										type: 'object',
										properties: { _id: { type: 'string' }, username: { type: 'string' } },
										required: ['_id', 'username'],
									},
									roles: { type: 'array', items: { type: 'string' } },
								},
								required: ['rid', 'u', 'roles'],
							},
						},
					},
					required: ['roles'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function () {
			const { rid } = this.queryParams;
			const roles = await executeGetRoomRoles(rid, this.user);

			return API.v1.success({
				roles,
			});
		},
	)
	.get(
		'rooms.adminRooms.privateRooms',
		{
			summary: 'List Private Rooms as Admin',
			tags: ['Rooms'],
			parameterDescriptions: {
				filter: 'Text used to filter the rooms by name.',
				sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"name": 1}`; defaults to `{"default": -1, "name": 1}`.',
			},
			authRequired: true,
			permissionsRequired: ['view-room-administration'],
			query: ajvQuery.compile<{
				filter?: string;
				offset?: number;
				count?: number;
				sort?: string;
			}>({
				type: 'object',
				properties: {
					filter: { type: 'string' },
					...paginationQueryProperties,
					sort: { type: 'string' },
				},
				additionalProperties: true,
			}),
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				200: ajv.compile<{
					rooms: Array<Pick<IRoom, RoomAdminFieldsType> & IRoomAbacRedaction>;
					count: number;
					offset: number;
					total: number;
				}>({
					type: 'object',
					properties: {
						rooms: {
							type: 'array',
							items: { type: 'object' }, // relaxed: IRoom subset
						},
						...paginatedResponseProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['rooms', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();
			const { filter } = this.queryParams;

			const name = (filter || '').trim();

			const { cursor, totalCount } = Rooms.findPrivateRoomsAndTeamsPaginated(name, {
				skip: offset,
				limit: count,
				sort: sort || { default: -1, name: 1 },
				projection: adminFields,
			});

			const [rooms, total] = await Promise.all([cursor.map(stripABACManagedFieldsForAdmin).toArray(), totalCount]);

			return API.v1.success({
				rooms: await scopeAdminRoomsForAbac(rooms, this.userId),
				count: rooms.length,
				offset,
				total,
			});
		},
	)
	.post(
		'rooms.invite',
		{
			summary: 'Accept or Reject a Federated Room Invite',
			tags: ['Federation'],
			authRequired: true,
			body: isRoomsInviteProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: { type: 'boolean', enum: [true] },
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const { roomId, action } = this.bodyParams;

			try {
				await FederationMatrix.handleInvite(roomId, this.userId, action);
				return API.v1.success();
			} catch (error) {
				return API.v1.failure({ error: `Failed to handle invite: ${error instanceof Error ? error.message : String(error)}` });
			}
		},
	)
	.post(
		'rooms.favorite',
		{
			summary: 'Favorite/Unfavourite a Room',
			tags: ['Rooms'],
			description: `Mark/Unmark a room as favourite.

### Changelog
| Version | Description   |
| ------- | --------------|
| 0.64.0   | Added        |`,
			examples: {
				body: {
					Example: {
						value: {
							roomId: 'GENERAL',
							favorite: true,
						},
					},
				},
			},
			authRequired: true,
			body: isRoomsFavoriteProps,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
							description: 'Indicates if the request was successful.',
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { favorite } = this.bodyParams;

			const room = await findRoomByIdOrName({ params: this.bodyParams });

			await toggleFavoriteMethod(this.userId, room._id, favorite);

			return API.v1.success();
		},
	)
	.post(
		'rooms.leave',
		{
			summary: 'Leave Room',
			tags: ['Rooms'],
			description: `Leave a room. The following permissions are required:
* \`leave-c\`: To leave a public room.
* \`leave-p\`: To leave private room.

### Changelog
| Version | Description   |
| ------- | --------------|
| 0.72.0  | Added         |`,
			authRequired: true,
			body: isRoomsLeaveProps,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: { type: 'boolean', enum: [true] },
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const room = await findRoomByIdOrName({ params: this.bodyParams });

			const user = await Users.findOneById(this.userId);

			if (!user) {
				return API.v1.failure('error-invalid-user');
			}

			await leaveRoomMethod(user, room._id);

			return API.v1.success();
		},
	)
	.post(
		'rooms.banUser',
		{
			summary: 'Ban User from Room',
			tags: ['Rooms'],
			authRequired: true,
			body: isRoomsBanUserProps,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: { success: { type: 'boolean', enum: [true] } },
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const user = await getUserFromParams(this.bodyParams);

			if (!user.username) {
				return API.v1.failure('Invalid user');
			}

			await banUserFromRoomMethod(this.userId, { rid: this.bodyParams.roomId, username: user.username });

			return API.v1.success();
		},
	)
	.post(
		'rooms.unbanUser',
		{
			summary: 'Unban User from Room',
			tags: ['Rooms'],
			authRequired: true,
			body: isRoomsUnbanUserProps,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: { success: { type: 'boolean', enum: [true] } },
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const user = await getUserFromParams(this.bodyParams, true);

			if (!user.username) {
				return API.v1.failure('Invalid user');
			}

			await unbanUserFromRoom(this.userId, { rid: this.bodyParams.roomId, username: user.username });

			return API.v1.success();
		},
	)
	.get(
		'rooms.bannedUsers',
		{
			summary: 'List Banned Users of a Room',
			tags: ['Rooms'],
			parameterDescriptions: {
				roomId: 'ID of the room whose banned users are listed.',
			},
			authRequired: true,
			query: isRoomsBannedUsersProps,
			response: {
				200: roomsBannedUsersResponseSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { roomId } = this.queryParams;

			if (!(await canAccessRoomIdAsync(roomId, this.userId))) {
				return API.v1.forbidden();
			}

			const { offset, count } = await getPaginationItems(this.queryParams);

			const { cursor, totalCount } = Subscriptions.findPaginated(
				{ rid: roomId, status: 'BANNED' as const },
				{ sort: { ts: 1 }, skip: offset, limit: count, projection: { 'u._id': 1 } },
			);

			const [bannedSubs, total] = await Promise.all([cursor.toArray(), totalCount]);

			const userIds = bannedSubs.map((sub) => sub.u._id);
			const users = await Users.find<RequiredField<Pick<IUser, '_id' | 'username' | 'name'>, '_id' | 'username'>>(
				{ _id: { $in: userIds } },
				{ projection: { username: 1, name: 1 } },
			).toArray();

			return API.v1.success({
				bannedUsers: users,
				count: users.length,
				offset,
				total,
			});
		},
	)
	.get(
		'rooms.history',
		{
			summary: 'Get Room History',
			tags: ['Rooms'],
			description: `Returns the message history of a room of any type, with cursor-based pagination. Hidden system messages are excluded.

When the **Allow Anonymous Read** (\`Accounts_AllowAnonymousRead\`) setting is enabled, public channels can be read without authentication.

This endpoint replaces the \`loadHistory\`, \`loadNextMessages\`, and \`loadSurroundingMessages\` Realtime API methods, which were removed in 9.0.0.

Permission required: \`preview-c-room\` (only to read a public channel you have not joined)

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
			examples: {
				query: {
					roomId: '6GFJ3tbmHiyHbahmC',
					count: 20,
					previous: '1790157600000',
					next: '1790157900000',
					aroundId: 'Xq8sLpW3nZr2TmKeA',
					lastSeen: '2026-09-23T09:00:00.000Z',
					showThreadMessages: true,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								messages: [
									{
										_id: 'Xq8sLpW3nZr2TmKeA',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: 'The release checklist is ready for review.',
										ts: '2026-09-23T10:05:00.000Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'dana.reyes',
											name: 'Dana Reyes',
										},
										_updatedAt: '2026-09-23T10:05:00.000Z',
										mentions: [],
										channels: [],
									},
									{
										_id: 'Bv5nTq7RkWz3YpLcD',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: 'Thanks, I will take a look this afternoon.',
										ts: '2026-09-23T10:00:00.000Z',
										u: {
											_id: 'kP3wQz8LmNvT5rXyB',
											username: 'sam.okafor',
											name: 'Sam Okafor',
										},
										_updatedAt: '2026-09-23T10:00:00.000Z',
										mentions: [],
										channels: [],
									},
								],
								cursor: {
									next: null,
									previous: '1790157600000',
								},
								unreadNotLoaded: 0,
								success: true,
							},
						},
					},
					400: {
						'Cursor Conflict': {
							value: {
								success: false,
								error: 'Only one of "next", "previous" and "aroundId" can be provided [error-cursor-conflict]',
								errorType: 'error-cursor-conflict',
							},
						},
						'Invalid Cursor': {
							value: {
								success: false,
								error: 'Invalid pagination cursor [error-invalid-cursor]',
								errorType: 'error-invalid-cursor',
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'forbidden',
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
			parameterDescriptions: {
				roomId: 'The room ID. You must have access to the room.',
				count:
					'The number of messages to return. The default is 20. The value is capped by the **Max Record Amount** (`API_Upper_Count_Limit`) setting.',
				previous:
					'The `cursor.previous` value from a previous response. Returns the messages older than that position. If `cursor.previous` is `null`, there are no older messages. Cannot be combined with `next` or `aroundId`.',
				next: 'The `cursor.next` value from a previous response. Returns the messages newer than that position. If `cursor.next` is `null`, there are no newer messages. Cannot be combined with `previous` or `aroundId`.',
				aroundId:
					'The ID of a message in the room. It loads messages centered around that message, including the message itself. Use it to jump to a specific message, such as a quoted message or a search result. Cannot be combined with `next` or `previous`.',
				lastSeen:
					"An ISO 8601 date-time for the user's last-read position. It does not limit the returned messages. When the oldest returned message is newer than this value, the response includes `firstUnread` and `unreadNotLoaded`.",
				showThreadMessages: 'Whether to include thread replies that were not also sent to the room. The default is `true`.',
			},
			authOrAnonRequired: true,
			query: isRoomsHistoryProps,
			response: {
				200: roomsHistoryResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
			rateLimiterOptions: {
				numRequestsAllowed: 20,
				intervalTimeInMS: 10000,
			},
		},
		async function action() {
			const { roomId, next, previous, aroundId, lastSeen, showThreadMessages = true } = this.queryParams;

			if ([next, previous, aroundId].filter(Boolean).length > 1) {
				throw new ClientSafeError('error-cursor-conflict', 'Only one of "next", "previous" and "aroundId" can be provided');
			}

			// Defaults to 20 (matching the replaced DDP method) instead of API_Default_Count, but still
			// honors the API_Upper_Count_Limit cap.
			const { count } = await getPaginationItems({ count: this.queryParams.count ?? 20 });

			const room = await Rooms.findOneById(roomId, { projection: { ...roomAccessAttributes, t: 1, sysMes: 1 } });

			if (!room) {
				return API.v1.notFound();
			}

			// Also covers anonymous reads: the auth middleware already gated on Accounts_AllowAnonymousRead.
			if (!(await canAccessRoomAsync(room, this.user))) {
				return API.v1.forbidden();
			}

			if (
				this.userId &&
				room.t === 'c' &&
				!(await hasPermissionAsync(this.userId, 'preview-c-room')) &&
				!(await Subscriptions.findOneByRoomIdAndUserId(roomId, this.userId, { projection: { _id: 1 } }))
			) {
				return API.v1.forbidden();
			}

			let around: IMessage | undefined;
			if (aroundId) {
				const message = await Messages.findOneVisibleByRoomIdAndMessageId(roomId, aroundId);
				if (!message) {
					return API.v1.notFound();
				}
				around = message;
			}

			const result = await loadRoomHistory({
				userId: this.userId,
				next,
				previous,
				around,
				lastSeen: lastSeen ? new Date(lastSeen) : undefined,
				count,
				showThreadMessages,
				room,
			});

			return API.v1.success(result);
		},
	);
type RoomEndpoints = ExtractRoutesFromAPI<typeof roomEndpoints> &
	ExtractRoutesFromAPI<typeof roomDeleteEndpoint> &
	ExtractRoutesFromAPI<typeof roomsSaveNotificationEndpoint> &
	ExtractRoutesFromAPI<typeof roomsSaveDraftEndpoint>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends RoomEndpoints {}
}
