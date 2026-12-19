import { Team, Room, ClientSafeError } from '@rocket.chat/core-services';
import {
	TeamType,
	type IIntegration,
	type IMessage,
	type IRoom,
	type ISubscription,
	type ITeam,
	type IUploadWithUser,
	type IUser,
	type RoomType,
	type UserStatus,
} from '@rocket.chat/core-typings';
import { Integrations, Messages, Rooms, Subscriptions, Uploads, Users } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	isChannelsAddAllProps,
	isChannelsArchiveProps,
	isChannelsConvertToTeamProps,
	isChannelsCreateProps,
	isChannelsDeleteProps,
	isChannelsFilesListProps,
	isChannelsGetAllUserMentionsByChannelProps,
	isChannelsHistoryProps,
	isChannelsJoinProps,
	isChannelsKickProps,
	isChannelsLeaveProps,
	isChannelsListProps,
	isChannelsMessagesProps,
	isChannelsModeratorsProps,
	isChannelsOnlineProps,
	isChannelsOpenProps,
	isChannelsRolesProps,
	isChannelsSetAnnouncementProps,
	isChannelsSetReadOnlyProps,
	isChannelsUnarchiveProps,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { isTruthy } from '@rocket.chat/tools';
import type { Filter } from 'mongodb';

import { canAccessRoomAsync } from '../../lib/authorization';
import { hasAllPermissionAsync, hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { eraseRoom } from '../../lib/eraseRoom';
import { findUsersOfRoom } from '../../lib/findUsersOfRoom';
import { mountIntegrationQueryBasedOnPermissions } from '../../lib/integrations/lib/mountQueriesBasedOnPermission';
import { openRoom } from '../../lib/openRoom';
import { invitesByRawUsername } from '../../lib/rooms/invitesByRawUsername';
import { getUsersHiddenFrom, filterHiddenUsers, redactHiddenUsers } from '../../lib/statusVisibility/hiddenUsers';
import { normalizeMessagesForUser } from '../../lib/utils/lib/normalizeMessagesForUser';
import { getChannelHistory } from '../../meteor-methods/messages/getChannelHistory';
import { getUserMentionsByChannel } from '../../meteor-methods/messages/getUserMentionsByChannel';
import { addAllUserToRoomFn } from '../../meteor-methods/rooms/addAllUserToRoom';
import { addRoomLeader } from '../../meteor-methods/rooms/addRoomLeader';
import { addRoomModerator } from '../../meteor-methods/rooms/addRoomModerator';
import { addRoomOwner } from '../../meteor-methods/rooms/addRoomOwner';
import { addUsersToRoomMethod } from '../../meteor-methods/rooms/addUsersToRoom';
import { executeArchiveRoom } from '../../meteor-methods/rooms/archiveRoom';
import { createChannelMethod } from '../../meteor-methods/rooms/createChannel';
import { executeGetRoomRoles } from '../../meteor-methods/rooms/getRoomRoles';
import { hideRoomMethod } from '../../meteor-methods/rooms/hideRoom';
import { leaveRoomMethod } from '../../meteor-methods/rooms/leaveRoom';
import { removeRoomLeader } from '../../meteor-methods/rooms/removeRoomLeader';
import { removeRoomModerator } from '../../meteor-methods/rooms/removeRoomModerator';
import { removeRoomOwner } from '../../meteor-methods/rooms/removeRoomOwner';
import { removeUserFromRoomMethod } from '../../meteor-methods/rooms/removeUserFromRoom';
import { saveRoomSettings } from '../../meteor-methods/rooms/saveRoomSettings';
import { executeUnarchiveRoom } from '../../meteor-methods/rooms/unarchiveRoom';
import { settings } from '../../settings';
import { API } from '../api';
import { addUserToFileObj } from '../lib/addUserToFileObj';
import { composeRoomWithLastMessage } from '../lib/composeRoomWithLastMessage';
import { getPaginationItems } from '../lib/getPaginationItems';
import { getUserFromParams, getUserListFromParams, getUsernameListFromParams } from '../lib/getUserFromParams';

// Returns the channel IF found otherwise it will return the failure of why it didn't. Check the `statusCode` property
async function findChannelByIdOrName({
	params,
	checkedArchived = true,
	userId,
}: {
	params:
		| {
				roomId?: string;
		  }
		| {
				roomName?: string;
		  };
	userId?: string;
	checkedArchived?: boolean;
}): Promise<IRoom> {
	const projection = { ...API.v1.defaultFieldsToExclude };

	let room;
	if ('roomId' in params) {
		room = await Rooms.findOneById(params.roomId || '', { projection });
	} else if ('roomName' in params) {
		room = await Rooms.findOneByName(params.roomName || '', { projection });
	}

	if (!room || (room.t !== 'c' && room.t !== 'l')) {
		throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any channel');
	}

	if (checkedArchived && room.archived) {
		throw new ClientSafeError('error-room-archived', `The channel, ${room.name}, is archived`);
	}
	if (userId && room.lastMessage) {
		const [lastMessage] = await normalizeMessagesForUser([room.lastMessage], userId);
		room.lastMessage = lastMessage;
	}

	return room;
}

const channelResponseSchema = ajv.compile<{ channel: IRoom }>({
	type: 'object',
	properties: {
		channel: { $ref: '#/components/schemas/IRoom' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['channel', 'success'],
	additionalProperties: false,
});

// channels.info also serves omnichannel ('l') rooms (e.g. livechat test helpers call it), which lack the
// owner `u` that IRoom requires. Accept a full IRoom or any room-shaped object so both types validate.
const channelInfoResponseSchema = ajv.compile<{ channel: IRoom }>({
	type: 'object',
	properties: {
		channel: {
			anyOf: [
				{ $ref: '#/components/schemas/IRoom' },
				{
					type: 'object',
					properties: { _id: { type: 'string' }, t: { type: 'string' } },
					required: ['_id', 't'],
					additionalProperties: true,
				},
			],
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['channel', 'success'],
	additionalProperties: false,
});

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const stringFieldResponseSchema = <T>(field: 'description' | 'purpose' | 'topic') =>
	ajv.compile<T>({
		type: 'object',
		properties: {
			[field]: { type: 'string' },
			success: { type: 'boolean', enum: [true] },
		},
		required: [field, 'success'],
		additionalProperties: false,
	});

const descriptionResponseSchema = stringFieldResponseSchema<{ description: string }>('description');
const purposeResponseSchema = stringFieldResponseSchema<{ purpose: string }>('purpose');
const topicResponseSchema = stringFieldResponseSchema<{ topic: string }>('topic');

const roomSettingBody = <T>(field: string, fieldSchema: Record<string, unknown>) =>
	ajv.compile<T>({
		type: 'object',
		properties: {
			roomId: { type: 'string' },
			roomName: { type: 'string' },
			[field]: fieldSchema,
		},
		required: [field],
		anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
		additionalProperties: false,
	});

// Body validator for POSTs targeting a single room (roomId or roomName) with no other required field.
const roomTargetBody = <T>() =>
	ajv.compile<T>({
		type: 'object',
		properties: {
			roomId: { type: 'string' },
			roomName: { type: 'string' },
		},
		anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
		additionalProperties: false,
	});

// Query validator for GETs targeting a single room (roomId or roomName).
const roomTargetQuery = ajvQuery.compile<{ roomId?: string; roomName?: string }>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		roomName: { type: 'string' },
	},
	anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
	additionalProperties: false,
});

const channelsListResponseSchema = ajv.compile<{ channels: IRoom[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		channels: { type: 'array', items: { $ref: '#/components/schemas/IRoom' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['channels', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'channels.addAll',
	{
		summary: 'Add all Users to a Channel',
		tags: ['Channels'],
		description: `Adds all users in the workspace to a public room. Permission required: \`add-all-to-room\`.
The maximum number of users you can add at once depends on your workspace's REST API settings. To access this setting, go to **Manage** > **Workspace** > **Settings** > **General** > **REST API** > **User Limit for Adding All Users to Channel**.

### Changelog
| Version | Description               |
| ------- | ------------------------- |
|0.55.0   | Added \`activeUsersOnly\` param |
|0.48.0   | Renamed to \`channels.addAll\` from \`channel.addAll\`|`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						activeUsersOnly: true,
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'channelname',
								t: 'c',
								usernames: ['example', 'rocket.cat'],
								msgs: 0,
								u: {
									_id: 'aobEdbYhXfu5hkeqG',
									username: 'example',
								},
								ts: '2016-05-30T13:42:25.304Z',
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsAddAllProps,
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { activeUsersOnly, ...params } = this.bodyParams;
		const findResult = await findChannelByIdOrName({ params, userId: this.userId });

		await addAllUserToRoomFn(this.userId, findResult._id, activeUsersOnly === 'true' || activeUsersOnly === 1);

		return API.v1.success({
			channel: await findChannelByIdOrName({ params, userId: this.userId }),
		});
	},
);

API.v1.post(
	'channels.archive',
	{
		summary: 'Archive Channel',
		tags: ['Channels'],
		description: `Archive a channel. Permission required: \`archive-room\`
### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.48.0  | Added                    |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
					},
				},
			},
			response: {
				400: {
					'Channel is already archived': {
						value: {
							success: false,
							error: 'The channel, add-room-websocket, is archived [error-room-archived]',
							errorType: 'error-room-archived',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsArchiveProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		await executeArchiveRoom(this.userId, findResult._id);

		return API.v1.success();
	},
);

API.v1.post(
	'channels.unarchive',
	{
		summary: 'Unarchive a Channel',
		tags: ['Channels'],
		description: `Unarchive a channel. Permission required: \`unarchive-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
|0.48.0   | Added       |`,
		authRequired: true,
		body: isChannelsUnarchiveProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({
			params: this.bodyParams,
			checkedArchived: false,
		});

		if (!findResult.archived) {
			return API.v1.failure(`The channel, ${findResult.name}, is not archived`);
		}

		await executeUnarchiveRoom(this.userId, findResult._id);

		return API.v1.success();
	},
);

const channelsHistoryResponseSchema = ajv.compile<{ messages: IMessage[]; firstUnread?: IMessage; unreadNotLoaded?: number }>({
	type: 'object',
	properties: {
		messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
		firstUnread: { $ref: '#/components/schemas/IMessage' },
		unreadNotLoaded: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['messages', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.history',
	{
		summary: 'Get Channel History',
		tags: ['Channels'],
		description: `Retrieves the history of a channel. You must be a member of the channel or have the \`preview-c-room\` permission.

### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.75.0 | Added offset property      |
| 0.47.0  | Added                     |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
				count: 50,
				offset: 50,
				latest: '2016-09-30T13:42:25.304Z',
				oldest: '2016-05-30T13:42:25.304Z',
				inclusive: true,
				showThreadMessages: true,
				unreads: false,
			},
			response: {
				200: {
					Example: {
						value: {
							messages: [
								{
									_id: 'AkzpHAvZpdnuchw2a',
									rid: 'ByehQjC44FwMeiLbX',
									msg: 'hi',
									ts: '2016-12-09T12:50:51.555Z',
									u: {
										_id: 'y65tAmHs93aDChMWu',
										username: 'testing',
									},
									_updatedAt: '2016-12-09T12:50:51.562Z',
								},
								{
									_id: 'vkLMxcctR4MuTxreF',
									t: 'uj',
									rid: 'ByehQjC44FwMeiLbX',
									ts: '2016-12-08T15:41:37.730Z',
									msg: 'testing2',
									u: {
										_id: 'bRtgdhzM6PD9F8pSx',
										username: 'testing2',
									},
									groupable: false,
									_updatedAt: '2016-12-08T16:03:25.235Z',
								},
								{
									_id: 'bfRW658nEyEBg75rc',
									t: 'uj',
									rid: 'ByehQjC44FwMeiLbX',
									ts: '2016-12-07T15:47:49.099Z',
									msg: 'testing',
									u: {
										_id: 'nSYqWzZ4GsKTX4dyK',
										username: 'testing1',
									},
									groupable: false,
									_updatedAt: '2016-12-07T15:47:49.099Z',
								},
								{
									_id: 'pbuFiGadhRZTKouhB',
									t: 'uj',
									rid: 'ByehQjC44FwMeiLbX',
									ts: '2016-12-06T17:57:38.635Z',
									msg: 'testing',
									u: {
										_id: 'y65tAmHs93aDChMWu',
										username: 'testing',
									},
									groupable: false,
									_updatedAt: '2016-12-06T17:57:38.635Z',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			latest: 'The end of time range of messages to retrieve. The default value is the current date and time.',
			oldest: 'The start of the time range of messages to retrieve',
			inclusive: 'Whether messages which land on the latest and oldest dates should be included. The default value is false.',
			showThreadMessages: 'Whether thread messages should be included in the response',
			unreads: 'Whether the number of unread messages should be included. The default value is false.',
		},
		authRequired: true,
		query: isChannelsHistoryProps,
		response: {
			200: channelsHistoryResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { unreads, oldest, latest, showThreadMessages, inclusive, ...params } = this.queryParams;
		const findResult = await findChannelByIdOrName({
			params,
			checkedArchived: false,
		});

		const { count = 20, offset = 0 } = await getPaginationItems(this.queryParams);

		const result = await getChannelHistory({
			rid: findResult._id,
			fromUserId: this.userId,
			latest: latest ? new Date(latest) : new Date(),
			oldest: oldest ? new Date(oldest) : undefined,
			inclusive: inclusive === 'true',
			offset,
			count,
			unreads: unreads === 'true',
			showThreadMessages: showThreadMessages === 'true',
		});

		if (!result || typeof result !== 'object' || Array.isArray(result)) {
			return API.v1.forbidden();
		}

		return API.v1.success(result);
	},
);

const rolesResponseSchema = ajv.compile<{
	roles: { rid: string; u: { _id: string; username: string; name?: string }; roles: string[] }[];
}>({
	type: 'object',
	properties: {
		roles: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					rid: { type: 'string' },
					u: {
						type: 'object',
						properties: { _id: { type: 'string' }, username: { type: 'string' }, name: { type: 'string' } },
						required: ['_id', 'username'],
						additionalProperties: false,
					},
					roles: { type: 'array', items: { type: 'string' } },
				},
				required: ['_id', 'rid', 'u', 'roles'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['roles', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.roles',
	{
		summary: 'Get Channel Roles',
		tags: ['Channels'],
		description: `Lists all user's roles in the channel.

### Changelog

| Version | Description |
| ------- | ----------- |
|0.65.0  | Added        |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
			},
			response: {
				200: {
					Success: {
						value: {
							roles: [
								{
									_id: 'rGNoXwYuZshq9FENQ',
									rid: 'WDuJLFkjwk6L7LdFC',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
									},
									roles: ['owner'],
								},
								{
									_id: '64ef8a982c26843a68c1f7ae',
									rid: 'WDuJLFkjwk6L7LdFC',
									u: {
										_id: '5fRTXMt7DMJbpPJfh',
										username: 'test.test',
										name: 'Testtest',
									},
									roles: ['leader'],
								},
							],
							success: true,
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
		query: isChannelsRolesProps,
		response: {
			200: rolesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.queryParams });

		const roles = await executeGetRoomRoles(findResult._id, this.user);

		return API.v1.success({
			roles,
		});
	},
);

API.v1.post(
	'channels.join',
	{
		summary: 'Join a Channel',
		tags: ['Channels'],
		description: `Join a public channel.

### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.49.0  | Added                  |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						joinCode: '1234',
					},
				},
			},
			response: {
				200: {
					Example: {
						value: {
							channel: {
								_id: 'nxXKHF2o2nzKYtFMM',
								name: 'test',
								fname: 'test',
								t: 'c',
								msgs: 8,
								usersCount: 2,
								u: {
									_id: 'rocketchat.internal.admin.test',
									username: 'rocketchat.internal.admin.test',
								},
								customFields: {},
								broadcast: false,
								encrypted: false,
								ts: '2019-01-16T12:00:04.783Z',
								ro: false,
								sysMes: true,
								default: false,
								_updatedAt: '2019-01-16T12:06:30.426Z',
								joinCodeRequired: true,
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsJoinProps,
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { joinCode, ...params } = this.bodyParams;
		const findResult = await findChannelByIdOrName({ params });

		await Room.join({ room: findResult, user: this.user, joinCode });

		return API.v1.success({
			channel: await findChannelByIdOrName({ params, userId: this.userId }),
		});
	},
);

API.v1.post(
	'channels.kick',
	{
		summary: 'Remove User from Channel',
		tags: ['Channels'],
		description: `Remove a user from the channel.

Permissions required:
* \`remove-user\`: To remove a user from any room.
* \`kick-user-from-any-c-room\`: To remove a user from a public channel. You also need the \`remove-user\` permission.

### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.48.0  | Added                     |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						userId: 'rYhzFRd2QZjNwAAXX',
					},
				},
			},
			response: {
				200: {
					Example: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'invite-me',
								t: 'c',
								usernames: ['testing1'],
								msgs: 0,
								u: {
									_id: 'aobEdbYhXfu5hkeqG',
									username: 'testing1',
								},
								ts: '2016-12-09T15:08:58.042Z',
								ro: false,
								sysMes: true,
								_updatedAt: '2016-12-09T15:22:40.656Z',
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsKickProps,
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { ...params /* userId */ } = this.bodyParams;
		const findResult = await findChannelByIdOrName({ params });

		const user = await getUserFromParams(this.bodyParams);
		if (!user?.username) {
			return API.v1.failure('Invalid user');
		}

		await removeUserFromRoomMethod(this.userId, { rid: findResult._id, username: user.username });

		return API.v1.success({
			channel: await findChannelByIdOrName({ params, userId: this.userId }),
		});
	},
);

API.v1.post(
	'channels.leave',
	{
		summary: 'Leave  Channel',
		tags: ['Channels'],
		description: `Leave a public channel. Permission required: \`leave-c\`
### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.48.0  | Added                  |`,
		examples: {
			response: {
				200: {
					Example: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'invite-me',
								t: 'c',
								usernames: ['testing2'],
								msgs: 0,
								u: {
									_id: 'aobEdbYhXfu5hkeqG',
									username: 'testing1',
								},
								ts: '2016-12-09T15:08:58.042Z',
								ro: false,
								sysMes: true,
								_updatedAt: '2016-12-09T15:22:40.656Z',
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsLeaveProps,
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { ...params } = this.bodyParams;
		const findResult = await findChannelByIdOrName({ params });

		const user = await Users.findOneById(this.userId);
		if (!user) {
			return API.v1.failure('Invalid user');
		}
		await leaveRoomMethod(user, findResult._id);

		return API.v1.success({
			channel: await findChannelByIdOrName({ params, userId: this.userId }),
		});
	},
);

const channelsMessagesResponseSchema = ajv.compile<{ messages: IMessage[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['messages', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.messages',
	{
		summary: 'Get Channel Messages',
		tags: ['Channels'],
		description: `Lists all the channel's messages. Permissions required: \`view-c-room\`, \`view-joined-room\`

### Changelog

| Version | Description                                  |
| ------- | -------------------------------------------- |
|9.0.0   | Removed the \`query\` parameter.       |
| 7.0.0  | Added \`mentionIds\`, \`starredIds\`, \`pinned\` query parameters.|        
| 0.59.0  | Added                                        |`,
		examples: {
			query: {
				roomId: 'jdiue8TGkodp',
				count: 50,
				offset: 50,
				mentionIds: '838ndhd79w',
				starredIds: 'dud0wu900',
				pinned: 'true',
			},
			response: {
				200: {
					Success: {
						value: {
							messages: [
								{
									_id: 'uASTuwBEu7SBDAxxh',
									rid: '6513afeda2f73c7460e18c86',
									msg: 'threaads produced links',
									ts: '2023-09-27T04:36:47.522Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									_updatedAt: '2023-09-27T04:36:47.698Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'threaads produced links',
												},
											],
										},
									],
								},
								{
									_id: 'B7Yms4bCvgJsitrBq',
									rid: '6513afeda2f73c7460e18c86',
									msg: 'always do',
									ts: '2023-09-27T04:34:38.818Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									_updatedAt: '2023-09-27T04:34:38.900Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'always do',
												},
											],
										},
									],
								},
								{
									_id: '3rfQYmS8MzCKnQbcu',
									rid: '6513afeda2f73c7460e18c86',
									msg: '',
									ts: '2023-09-27T04:34:34.259Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									_updatedAt: '2023-09-27T04:36:38.258Z',
									urls: [],
									mentions: [],
									channels: [],
									replies: ['rbAXPnMktTFbNpwtJ'],
									tcount: 0,
									tlm: '2023-09-27T04:34:50.746Z',
									attachments: [],
									editedAt: '2023-09-27T04:36:19.494Z',
									editedBy: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
									},
									reactions: {},
									t: 'rm',
								},
								{
									_id: '6513b143a2f73c7460e18c88',
									rid: '6513afeda2f73c7460e18c86',
									msg: 'test messages',
									ts: '2023-09-27T04:34:34.259Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									_updatedAt: '2023-09-27T04:36:19.486Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'test messages',
												},
											],
										},
									],
									replies: ['rbAXPnMktTFbNpwtJ'],
									tcount: 1,
									tlm: '2023-09-27T04:34:50.746Z',
									_hidden: true,
									parent: '3rfQYmS8MzCKnQbcu',
									editedAt: '2023-09-27T04:36:19.485Z',
									editedBy: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
									},
								},
							],
							count: 4,
							offset: 0,
							total: 4,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomId: 'The room id.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			mentionIds:
				'Filter the messages where a user has been mentioned by the userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
			starredIds: 'Filter the messages a user have starred by userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
			pinned: 'Filter pinned messages.',
		},
		authRequired: true,
		query: isChannelsMessagesProps,
		permissionsRequired: ['view-c-room'],
		response: {
			200: channelsMessagesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { mentionIds, starredIds, pinned } = this.queryParams;
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const findResult = await findChannelByIdOrName({
			params: 'roomId' in this.queryParams ? { roomId: this.queryParams.roomId } : { roomName: this.queryParams.roomName },
			checkedArchived: false,
		});

		const parseIds = (ids: string | undefined, field: string) =>
			typeof ids === 'string' && ids ? { [field]: { $in: ids.split(',').map((id) => id.trim()) } } : {};

		const ourQuery = {
			rid: findResult._id,
			...parseIds(mentionIds, 'mentions._id'),
			...parseIds(starredIds, 'starred._id'),
			...(String(pinned).toLowerCase() === 'true' ? { pinned: true } : {}),
			_hidden: { $ne: true },
		};

		if (!(await canAccessRoomAsync(findResult, { _id: this.userId }))) {
			return API.v1.forbidden();
		}

		// Special check for the permissions
		if (
			(await hasPermissionAsync(this.user, 'view-joined-room')) &&
			!(await Subscriptions.findOneByRoomIdAndUserId(findResult._id, this.userId, { projection: { _id: 1 } }))
		) {
			return API.v1.forbidden();
		}

		const { cursor, totalCount } = Messages.findPaginated(ourQuery, {
			sort: sort || { ts: -1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [messages, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			messages: await normalizeMessagesForUser(messages, this.userId),
			count: messages.length,
			offset,
			total,
		});
	},
);

API.v1.post(
	'channels.open',
	{
		summary: 'Add Channel to User List',
		tags: ['Channels'],
		description: `Add a channel back to the user's list of channels in the workspace's sidebar.
### Changelog

| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`query\` parameter.       |
|0.48.0   | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsOpenProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { ...params } = this.bodyParams;

		const findResult = await findChannelByIdOrName({
			params,
			checkedArchived: false,
		});

		const sub = await Subscriptions.findOneByRoomIdAndUserId(findResult._id, this.userId);

		if (!sub) {
			return API.v1.failure(`The user/callee is not in the channel "${findResult.name}".`);
		}

		if (sub.open) {
			return API.v1.failure(`The channel, ${findResult.name}, is already open to the sender`);
		}

		await openRoom(this.userId, findResult._id);

		return API.v1.success();
	},
);

API.v1.post(
	'channels.setReadOnly',
	{
		summary: 'Set Channel ReadOnly',
		tags: ['Channels'],
		description: `Set a channel to be read-only or not. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
|0.49.0  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						readOnly: true,
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'testing0',
								t: 'c',
								msgs: 0,
								u: {
									_id: 'aiPqNoGkjpNDiRx6d',
									username: 'goose160',
								},
								ts: '2017-01-05T18:02:50.754Z',
								ro: true,
								sysMes: true,
								_updatedAt: '2017-01-05T19:02:24.429Z',
								usernames: ['goose160', 'graywolf336'],
								joinCodeRequired: true,
								muted: [],
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsSetReadOnlyProps,
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		if (findResult.ro === this.bodyParams.readOnly) {
			return API.v1.failure('The channel read only setting is the same as what it would be changed to.');
		}

		await saveRoomSettings(this.userId, findResult._id, 'readOnly', this.bodyParams.readOnly);

		return API.v1.success({
			channel: await findChannelByIdOrName({ params: this.bodyParams, userId: this.userId }),
		});
	},
);

const announcementResponseSchema = ajv.compile<{ announcement?: string }>({
	type: 'object',
	properties: {
		announcement: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

API.v1.post(
	'channels.setAnnouncement',
	{
		summary: 'Set Channel Announcement',
		tags: ['Channels'],
		description: `Set an announcement for the channel. Permission required: \`edit-room\`
### Changelog

| Version | Description |
| ------- | ----------- |
|0.63.0  | Added        |`,
		examples: {
			body: {
				Success: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						announcement: 'Test out everything',
					},
				},
			},
			response: {
				200: {
					Example: {
						value: {
							announcement: 'Test out everything',
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsSetAnnouncementProps,
		response: {
			200: announcementResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { announcement, ...params } = this.bodyParams;

		const findResult = await findChannelByIdOrName({ params });

		await saveRoomSettings(this.userId, findResult._id, 'roomAnnouncement', announcement);

		return API.v1.success({
			announcement: this.bodyParams.announcement,
		});
	},
);

const channelsMentionsResponseSchema = ajv.compile<{ mentions: IMessage[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		mentions: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['mentions', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.getAllUserMentionsByChannel',
	{
		summary: 'Get User Mentions in a Channel',
		tags: ['Channels'],
		description: `Get all the mentions of the authenticated user in a channel.

### Changelog
| Version | Description|
| ------- | -----------|
|9.0.0   | Removed the \`query\` parameter.       |
|0.63.0  | Added       |`,
		examples: {
			query: {
				roomId: 'jdiue8TGkodp',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							mentions: [
								{
									_id: 'mPmJ6cPAazzphJmGe',
									rid: '6513afeda2f73c7460e18c86',
									msg: '@roxie',
									ts: '2023-09-27T20:32:58.994Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									_updatedAt: '2023-09-27T20:32:59.171Z',
									urls: [],
									mentions: [
										{
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
											type: 'user',
										},
									],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'MENTION_USER',
													value: {
														type: 'PLAIN_TEXT',
														value: 'roxie',
													},
												},
											],
										},
									],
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
			roomId: 'The room id.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isChannelsGetAllUserMentionsByChannelProps,
		response: {
			200: channelsMentionsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { roomId } = this.queryParams;
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		const mentions = await getUserMentionsByChannel(this.userId, roomId, {
			sort: sort || { ts: 1 },
			skip: offset,
			limit: count,
		});

		const allMentions = await getUserMentionsByChannel(this.userId, roomId, {});

		return API.v1.success({
			mentions,
			count: mentions.length,
			offset,
			total: allMentions.length,
		});
	},
);

const moderatorsResponseSchema = ajv.compile<{ moderators: { _id: string; username?: string; name?: string }[] }>({
	type: 'object',
	properties: {
		moderators: {
			type: 'array',
			items: {
				type: 'object',
				properties: { _id: { type: 'string' }, username: { type: 'string' }, name: { type: 'string' } },
				required: ['_id'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['moderators', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.moderators',
	{
		summary: 'Get Channel Moderators',
		tags: ['Channels'],
		description: `
List all the moderators in a channel.

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.70.0 | Added        |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
			},
			response: {
				200: {
					Success: {
						value: {
							moderators: [
								{
									_id: 'rocket.cat',
									username: 'rocket.cat',
									name: 'Rocket.Cat',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			user: 'Accepted for compatibility; not used by this endpoint.',
			userId: 'Accepted for compatibility; not used by this endpoint.',
			username: 'Accepted for compatibility; not used by this endpoint.',
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
		},
		authRequired: true,
		query: isChannelsModeratorsProps,
		response: {
			200: moderatorsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { ...params } = this.queryParams;

		const findResult = await findChannelByIdOrName({ params });

		if (!(await canAccessRoomAsync(findResult, { _id: this.userId }))) {
			return API.v1.forbidden();
		}

		const moderators = await Subscriptions.findByRoomIdAndRoles(findResult._id, ['moderator'], {
			projection: { u: 1, _id: 0 },
		})
			.map((sub) => sub.u)
			.toArray();

		return API.v1.success({
			moderators,
		});
	},
);

API.v1.post(
	'channels.delete',
	{
		summary: 'Delete Channel',
		tags: ['Channels'],
		description: `Delete a channel. Any of the permssions are required:
* \`delete-c\`: Delete a public channel.
* \`delete-team-channel\`: Delete a channel part of a team. You also need the \`delete-c\` permission.

### Changelog

| Version | Description               |
| ------- | ------------------------- |
| 0.71.0  | Removed \`channel\` property|
| 0.49.0  | Added                     |`,
		authRequired: true,
		body: isChannelsDeleteProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const room = await findChannelByIdOrName({
			params: this.bodyParams,
			checkedArchived: false,
		});

		await eraseRoom(room._id, this.user);

		return API.v1.success();
	},
);

const channelsConvertToTeamResponseSchema = ajv.compile<{ team: ITeam }>({
	type: 'object',
	properties: {
		team: { $ref: '#/components/schemas/ITeam' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['team', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'channels.convertToTeam',
	{
		summary: 'Convert Channel to Team',
		tags: ['Channels'],
		description: `Convert a channel to a team.

Permissions required: \`create-team\`, \`edit-room\`. Both permissions are checked against the target channel, whether you identify it by \`channelId\` or \`channelName\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.7.0   | Enforced room permission checks regardless of whether the channel is identified by ID or name. |
| 3.13.0  | Added |`,
		examples: {
			body: {
				'Convert channel by ID': {
					value: {
						channelId: '6513afeda2f73c7460e18c86',
					},
				},
				'Convert channel by name': {
					value: {
						channelName: 'messages',
					},
				},
			},
			response: {
				200: {
					'Channel converted to team': {
						value: {
							team: {
								_id: '65149c7ea2f73c7460e18cab',
								name: 'messages',
								type: 0,
								createdAt: '2023-09-27T21:19:58.972Z',
								createdBy: {
									_id: 'rbAXPnMktTFbNpwtJ',
									username: 'roxie',
								},
								_updatedAt: '2023-09-27T21:19:58.972Z',
								roomId: '6513afeda2f73c7460e18c86',
							},
							success: true,
						},
					},
				},
				403: {
					'Missing channel permissions': {
						value: {
							success: false,
							error: 'forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsConvertToTeamProps,
		permissionsRequired: ['create-team'],
		response: {
			200: channelsConvertToTeamResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { channelId, channelName } = this.bodyParams;

		if (!channelId && !channelName) {
			return API.v1.failure('The parameter "channelId" or "channelName" is required');
		}

		const room = await findChannelByIdOrName({
			params: channelId !== undefined ? { roomId: channelId } : { roomName: channelName },
			userId: this.userId,
		});

		if (!room) {
			return API.v1.failure('Channel not found');
		}

		if (!(await hasAllPermissionAsync(this.user, ['create-team', 'edit-room'], room._id))) {
			return API.v1.forbidden();
		}

		const subscriptions = Subscriptions.findByRoomId(room._id, {
			projection: { 'u._id': 1 },
		});

		const members = (await subscriptions.toArray()).map((s: ISubscription) => s.u?._id);

		const teamData = {
			team: {
				name: room.name ?? '',
				type: room.t === 'c' ? 0 : 1,
			},
			members,
			room: {
				name: room.name,
				id: room._id,
			},
		};

		const team = await Team.create(this.userId, teamData);

		return API.v1.success({ team });
	},
);

API.v1.post(
	'channels.addModerator',
	{
		summary: 'Add Channel Moderator',
		tags: ['Channels'],
		description: `Assign the \`moderator\` role to a channel member. See <a href='https://docs.rocket.chat/docs/room-roles' target='_blank'>Room Roles</a> for details about the roles.

Permission required: \`set-moderator\`

### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.49.4  | Added                     |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						userId: 'b66oZ8i9pkeSko33v',
					},
				},
			},
			response: {
				400: {
					'User is already a moderator': {
						value: {
							success: false,
							error: 'User is already a moderator [error-user-already-moderator]',
							errorType: 'error-user-already-moderator',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsModeratorsProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		const user = await getUserFromParams(this.bodyParams);

		await addRoomModerator(this.userId, findResult._id, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'channels.addOwner',
	{
		summary: 'Add Channel Owner',
		tags: ['Channels'],
		description: `Assign the \`owner\` role to a channel member. See <a href='https://docs.rocket.chat/docs/room-roles' target='_blank'>Room Roles</a> for details about the roles.

Permission required:  \`set-owner\`
### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.49.4   | Added                    |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						userId: 'b66oZ8i9pkeSko33v',
					},
				},
			},
			response: {
				400: {
					'User is alrready an owner': {
						value: {
							success: false,
							error: 'User is already an owner [error-user-already-owner]',
							errorType: 'error-user-already-owner',
							details: {
								method: 'addRoomOwner',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsModeratorsProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		const user = await getUserFromParams(this.bodyParams);

		await addRoomOwner(this.userId, findResult._id, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'channels.close',
	{
		summary: 'Close Channel',
		tags: ['Channels'],
		description: `Remove a channel from the user's list of channels in the workspace sidebar. You can access it again from the **Directory**.
### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.48.0  | Added                     |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
					},
				},
			},
			response: {
				400: {
					'Channel is already closed': {
						value: {
							success: false,
							error: 'The channel, dlp, is already closed to the sender',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string }>(),
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({
			params: this.bodyParams,
			checkedArchived: false,
		});

		const sub = await Subscriptions.findOneByRoomIdAndUserId(findResult._id, this.userId);

		if (!sub) {
			return API.v1.failure(`The user/callee is not in the channel "${findResult.name}.`);
		}

		if (!sub.open) {
			return API.v1.failure(`The channel, ${findResult.name}, is already closed to the sender`);
		}

		await hideRoomMethod(this.userId, findResult._id);

		return API.v1.success();
	},
);

const countersResponseSchema = ajv.compile<{
	joined: boolean;
	members: number | null;
	unreads: number | null;
	unreadsFrom: Date | null;
	msgs: number | null;
	latest: Date | null;
	userMentions: number | null;
}>({
	type: 'object',
	properties: {
		joined: { type: 'boolean' },
		members: { type: ['number', 'null'] },
		unreads: { type: ['number', 'null'] },
		unreadsFrom: { type: ['string', 'null'] },
		msgs: { type: ['number', 'null'] },
		latest: { type: ['string', 'null'] },
		userMentions: { type: ['number', 'null'] },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['joined', 'members', 'unreads', 'unreadsFrom', 'msgs', 'latest', 'userMentions', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.counters',
	{
		summary: 'Get Channel Counters',
		tags: ['Channels'],
		description: `Gets channel counter for the authenticated user.

Permission required: \`view-room-administration\`
### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.65.0  | Added                     |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
				userId: 'RtycPC29hqLJfT9xj',
			},
			response: {
				200: {
					Example: {
						value: {
							joined: true,
							members: 23,
							unreads: 2,
							unreadsFrom: '2023-09-12T16:33:11.644Z',
							msgs: 7345,
							latest: '2023-09-25T22:50:07.979Z',
							userMentions: 0,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			userId: 'The user ID.',
		},
		authRequired: true,
		query: ajvQuery.compile<{ roomId?: string; roomName?: string; userId?: string }>({
			type: 'object',
			properties: {
				roomId: { type: 'string' },
				roomName: { type: 'string' },
				userId: { type: 'string' },
			},
			anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
			additionalProperties: false,
		}),
		response: {
			200: countersResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const access = await hasPermissionAsync(this.user, 'view-room-administration');
		const { userId } = this.queryParams;
		let user = this.userId;
		let unreads = null;
		let userMentions = null;
		let unreadsFrom = null;
		let joined = false;
		let msgs = null;
		let latest = null;
		let members = null;

		if (userId) {
			if (!access) {
				return API.v1.forbidden();
			}
			user = userId;
		}
		const room = await findChannelByIdOrName({
			params: this.queryParams,
		});
		const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, user);
		const lm = room.lm ? room.lm : room._updatedAt;

		if (subscription?.open) {
			unreads = await Messages.countVisibleByRoomIdBetweenTimestampsInclusive(subscription.rid, subscription.ls ?? subscription.ts, lm);
			unreadsFrom = subscription.ls || subscription.ts;
			userMentions = subscription.userMentions;
			joined = true;
		}

		if (access || joined) {
			msgs = room.msgs;
			latest = lm;
			members = await Users.countActiveUsersInNonDMRoom(room._id);
		}

		return API.v1.success({
			joined,
			members,
			unreads,
			unreadsFrom,
			msgs,
			latest,
			userMentions,
		});
	},
);

async function createChannelValidator(params: {
	user: { value: string };
	name?: { key: string; value?: string };
	members?: { key: string; value?: string[] };
	customFields?: { key: string; value?: string };
	teams?: { key: string; value?: string[] };
	teamId?: { key: string; value?: string };
}) {
	const teamId = params.teamId?.value;

	const team = teamId && (await Team.getInfoById(teamId));
	if (
		(!teamId && !(await hasPermissionAsync(params.user.value, 'create-c'))) ||
		(teamId && team && !(await hasPermissionAsync(params.user.value, 'create-team-channel', team.roomId)))
	) {
		throw new Error('unauthorized');
	}

	if (!params.name?.value) {
		throw new Error(`Param "${params.name?.key}" is required`);
	}

	if (params.members?.value && !Array.isArray(params.members.value)) {
		throw new Error(`Param "${params.members.key}" must be an array if provided`);
	}

	if (params.customFields?.value && !(typeof params.customFields.value === 'object')) {
		throw new Error(`Param "${params.customFields.key}" must be an object if provided`);
	}

	if (params.teams?.value && !Array.isArray(params.teams.value)) {
		throw new Error(`Param ${params.teams.key} must be an array`);
	}
}

async function createChannel(
	userId: string,
	params: {
		name?: string;
		members?: string[];
		customFields?: Record<string, any>;
		extraData?: Record<string, any>;
		readOnly?: boolean;
		excludeSelf?: boolean;
	},
): Promise<{ channel: IRoom }> {
	const readOnly = typeof params.readOnly !== 'undefined' ? params.readOnly : false;
	const id = await createChannelMethod(
		userId,
		params.name || '',
		params.members ? params.members : [],
		readOnly,
		params.customFields,
		params.extraData,
		params.excludeSelf,
	);

	return {
		channel: await findChannelByIdOrName({ params: { roomId: id.rid }, userId }),
	};
}

API.channels = {
	create: {
		validate: createChannelValidator,
		execute: createChannel,
	},
};

API.v1.post(
	'channels.create',
	{
		summary: 'Create Channel',
		tags: ['Channels'],
		description: `Create a public channel. Optionally, include specified users. The channel creator is included as a member by default. Permission required: \`create-c\`.
Channel naming has restraints following the regex filter \`[0-9a-zA-Z-_.]+\` by default. See <a href="https://docs.rocket.chat/docs/general#utf8" target="_blank">UTF8 Settings</a> to modify regex filter for channel names. Channel names must not allow for any whitespaces.

### Changelog

| Version | Description               |
| ------- | ------------------------- |
| 6.4.1   | Added \`excludeSelf\` param |
| 0.13.0  | Added                     |`,
		examples: {
			body: {
				Example: {
					value: {
						name: 'channelname',
						members: ['rocket.cat'],
						readOnly: true,
						excludeSelf: true,
						customFields: {
							type: 'default',
						},
						extraData: {
							broadcast: true,
							encrypted: false,
							teamId: '658441562dd9f928ad9951aa',
						},
					},
				},
			},
			response: {
				200: {
					Example: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'channelname',
								t: 'c',
								usernames: ['example'],
								msgs: 0,
								u: {
									_id: 'aobEdbYhXfu5hkeqG',
									username: 'example',
								},
								ts: '2016-05-30T13:42:25.304Z',
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsCreateProps,
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId, bodyParams } = this;

		await API.channels?.create.validate({
			user: {
				value: userId,
			},
			name: {
				value: bodyParams.name,
				key: 'name',
			},
			members: {
				value: bodyParams.members,
				key: 'members',
			},
			teams: {
				value: bodyParams.teams,
				key: 'teams',
			},
			teamId: {
				value: bodyParams.extraData?.teamId,
				key: 'teamId',
			},
		});

		if (bodyParams.teams) {
			const canSeeAllTeams = await hasPermissionAsync(this.user, 'view-all-teams');
			const teams = await Team.listByNames(bodyParams.teams, { projection: { _id: 1 } });
			const teamMembers = [];

			for (const team of teams) {
				const { records: members } = await Team.members(this.userId, team._id, canSeeAllTeams, {
					offset: 0,
					count: Number.MAX_SAFE_INTEGER,
				});
				const uids = members.map((member) => member.user.username);
				teamMembers.push(...uids);
			}

			const membersToAdd = new Set([...teamMembers, ...(bodyParams.members || [])]);
			bodyParams.members = [...membersToAdd].filter(Boolean) as string[];
		}

		const result = await API.channels?.create.execute(userId, bodyParams);
		if (!result) {
			return API.v1.failure('Failed to create channel');
		}

		return API.v1.success(result);
	},
);

// Uploads accept a client-supplied `fields` projection and store `content: null` for non-e2ee files,
// so items are partial and cannot be validated against $ref IUploadWithUser (required, non-null shape).
// Validate the array container strictly; leave item props open (only _id is guaranteed).
const channelsFilesResponseSchema = ajv.compile<{ files: IUploadWithUser[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		files: {
			type: 'array',
			items: {
				type: 'object',
				properties: { _id: { type: 'string' } },
				required: ['_id'],
				additionalProperties: true,
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['files', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.files',
	{
		summary: 'Get Channel Files',
		tags: ['Channels'],
		description: `Retrieves all the media files from a channel.

### Changelog
| Version | Description               |
| ------- | ------------------------- |
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 0.64.0 | Change userId to user object in response                    |
| 0.59.0  | Added                  |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
				count: 50,
				offset: 50,
				typeGroup: 'images',
				name: 'logo',
			},
			response: {
				200: {
					Example: {
						value: {
							files: [
								{
									_id: '651227bea2f73c7460e18c63',
									name: 'Screenshot (317).png',
									size: 288727,
									type: 'image/png',
									rid: 'siyr2oWQJBjQjhLwr',
									userId: 'rbAXPnMktTFbNpwtJ',
									store: 'GridFS:Uploads',
									_updatedAt: '2023-09-26T00:37:19.598Z',
									identify: {
										format: 'png',
										size: {
											width: 1920,
											height: 1080,
										},
									},
									complete: true,
									etag: '2Q2D8hSxCdhQLzcpx',
									path: '/file-upload/651227bea2f73c7460e18c63/Screenshot%20(317).png',
									progress: 1,
									token: 'da2aCAf88a',
									uploadedAt: '2023-09-26T00:37:18.168Z',
									uploading: false,
									url: 'http://localhost:3000/file-upload/651227bea2f73c7460e18c63/Screenshot%20(317).png',
									typeGroup: 'image',
									user: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
								},
								{
									_id: '64b589e6aa5ad4273bfc4db6',
									name: 'eicar.zip',
									size: 266,
									type: 'application/x-zip-compressed',
									rid: 'siyr2oWQJBjQjhLwr',
									userId: 'rbAXPnMktTFbNpwtJ',
									store: 'GridFS:Uploads',
									_updatedAt: '2023-07-17T18:35:18.242Z',
									complete: true,
									etag: 'JYaAzzFQSnxYQ7rWW',
									path: '/file-upload/64b589e6aa5ad4273bfc4db6/eicar.zip',
									progress: 1,
									token: '7a1A38Cb5a',
									uploadedAt: '2023-07-17T18:35:18.216Z',
									uploading: false,
									url: 'http://localhost:3000/file-upload/64b589e6aa5ad4273bfc4db6/eicar.zip',
									typeGroup: 'application',
									user: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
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
			},
		},
		parameterDescriptions: {
			onlyConfirmed: 'When truthy, only returns confirmed files, leaving out files that still have an expiration date.',
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			typeGroup: `Filter results by the type of file. Available options:
- \`all\`: Return all file types.
- \`image\`: Filter by image files.
- \`video\`: Filter by video files.
- \`audio\`: Filter by audio files.
- \`text\`: Filter by text documents.
- \`application\`: Filter by other file types.`,
			name: 'The name of the file to search for.',
		},
		authRequired: true,
		query: isChannelsFilesListProps,
		response: {
			200: channelsFilesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { typeGroup, name, roomId, roomName, onlyConfirmed } = this.queryParams;

		const findResult = await findChannelByIdOrName({
			params: {
				...(roomId ? { roomId } : {}),
				...(roomName ? { roomName } : {}),
			},
			checkedArchived: false,
		});

		if (!(await canAccessRoomAsync(findResult, { _id: this.userId }))) {
			return API.v1.forbidden();
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const filter = {
			rid: findResult._id,
			...(name ? { name: { $regex: name || '', $options: 'i' } } : {}),
			...(typeGroup ? { typeGroup } : {}),
			...(onlyConfirmed && { expiresAt: { $exists: false } }),
		};

		const { cursor, totalCount } = Uploads.findPaginatedWithoutThumbs(filter, {
			sort: sort || { name: 1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [files, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			files: await addUserToFileObj(files),
			count: files.length,
			offset,
			total,
		});
	},
);

const channelsGetIntegrationsQuery = ajvQuery.compile<{
	roomId?: string;
	roomName?: string;
	includeAllPublicChannels?: string;
	offset?: number;
	count?: number;
	sort?: string;
}>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		roomName: { type: 'string' },
		includeAllPublicChannels: { type: 'string' },
		...paginationQueryProperties,
		sort: { type: 'string' },
	},
	anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
	additionalProperties: false,
});

const channelsGetIntegrationsResponseSchema = ajv.compile<{
	integrations: IIntegration[];
	count: number;
	offset: number;
	total: number;
}>({
	type: 'object',
	properties: {
		integrations: {
			type: 'array',
			items: {
				oneOf: [{ $ref: '#/components/schemas/IIncomingIntegration' }, { $ref: '#/components/schemas/IOutgoingIntegration' }],
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['integrations', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.getIntegrations',
	{
		summary: 'Get Channel Integrations',
		tags: ['Channels'],
		description: `Retrieves the integrations that the channel has.
The endpoint requires at least one of the following integration permissions: 
- \`manage-incoming-integrations\`
- \`manage-own-incoming-integrations\`
- \`manage-outgoing-integrations\`
- \`manage-own-outgoing-integrations\`. 

It will return the integrations based on the user's permission. 

### Changelog
| Version | Description                                     |
| ------- | -------------------------------------------------- |
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 1.1.0   | Separate permissions in \`incoming\` and \`outgoing\`. |
| 0.49.0  | Added                                              |`,
		examples: {
			query: {
				roomId: 'jdiue8TGkodp',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Example: {
						value: {
							integrations: [
								{
									_id: 'WMQDChpnYTRmFre9h',
									enabled: true,
									username: 'rocket.cat',
									alias: 'Guggy',
									avatar: 'http://res.guggy.com/logo_128.png',
									name: 'Guggy',
									triggerWords: ['!guggy', 'guggy', 'gif+'],
									urls: ['http://text2gif.guggy.com/guggify'],
									token: '8DFS89DMKLWEN',
									script: "const config = {color: '#ffffff'};class Script{}",
									scriptEnabled: true,
									impersonateUser: false,
									scriptCompiled: 'function _classCallCheck(instance,Constructor){if(!(instance instanceof Constructor));',
									scriptError: '',
									type: 'webhook-outgoing',
									userId: 'rocket.cat',
									channel: [],
									_createdAt: '2017-01-05T17:06:05.660Z',
									_createdBy: {
										username: 'graywolf336',
										_id: 'R4jgcQaQhvvK6K3iY',
									},
									_updatedAt: '2017-01-05T17:06:05.660Z',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			includeAllPublicChannels: 'Set to `false` to leave out integrations that target all public channels; defaults to `true`.',
			roomName: 'Name of the channel; an alternative to `roomId`.',
			roomId: 'The room id.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: channelsGetIntegrationsQuery,
		permissionsRequired: {
			GET: {
				permissions: [
					'manage-outgoing-integrations',
					'manage-own-outgoing-integrations',
					'manage-incoming-integrations',
					'manage-own-incoming-integrations',
				],
				operation: 'hasAny',
			},
		},
		response: {
			200: channelsGetIntegrationsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({
			params: this.queryParams,
			checkedArchived: false,
		});

		if (!(await canAccessRoomAsync(findResult, { _id: this.userId }))) {
			return API.v1.forbidden();
		}

		let includeAllPublicChannels = true;
		if (typeof this.queryParams.includeAllPublicChannels !== 'undefined') {
			includeAllPublicChannels = this.queryParams.includeAllPublicChannels === 'true';
		}

		let ourQuery: { channel: string | { $in: string[] } } = {
			channel: `#${findResult.name}`,
		};

		if (includeAllPublicChannels) {
			ourQuery.channel = {
				$in: [ourQuery.channel as string, 'all_public_channels'],
			};
		}

		const params = this.queryParams;
		const { offset, count } = await getPaginationItems(params);
		const { sort, fields: projection } = await this.parseJsonQuery();

		ourQuery = Object.assign({}, ourQuery, await mountIntegrationQueryBasedOnPermissions(this.userId));

		const { cursor, totalCount } = Integrations.findPaginated(ourQuery, {
			sort: sort || { _createdAt: 1 },
			skip: offset,
			limit: count,
			projection,
		});

		const [integrations, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			integrations,
			count: integrations.length,
			offset,
			total,
		});
	},
);

API.v1.get(
	'channels.info',
	{
		summary: 'Get Channel Information',
		tags: ['Channels'],
		description: `Retrieves the information about the channel. This does not include archived channels. You must be a member of the channel.

### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.48.0  | Added                  |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
			},
			response: {
				200: {
					Example: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'testing',
								fname: 'testing',
								t: 'c',
								msgs: 0,
								usersCount: 2,
								u: {
									_id: 'HKKPmF8rZh45GMHWH',
									username: 'marcos.defendi',
								},
								customFields: {},
								broadcast: false,
								encrypted: false,
								ts: '2020-05-21T13:14:07.070Z',
								ro: false,
								default: false,
								sysMes: true,
								_updatedAt: '2020-05-21T13:14:07.096Z',
							},
							success: true,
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
		query: roomTargetQuery,
		response: {
			200: channelInfoResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({
			params: this.queryParams,
			checkedArchived: false,
			userId: this.userId,
		});

		if (!(await canAccessRoomAsync(findResult, { _id: this.userId }))) {
			return API.v1.forbidden();
		}

		return API.v1.success({
			channel: findResult,
		});
	},
);

const channelsInviteBody = ajv.compile<
	({ roomId: string } | { roomName: string }) &
		({ userId?: string; userIds?: string[] } | { username?: string; user?: string; usernames?: string[] })
>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		roomName: { type: 'string' },
		userId: { type: 'string' },
		username: { type: 'string' },
		user: { type: 'string' },
		userIds: { type: 'array', items: { type: 'string' } },
		usernames: { type: 'array', items: { type: 'string' } },
	},
	anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
	not: {
		allOf: [
			{ anyOf: [{ required: ['userId'] }, { required: ['userIds'] }] },
			{ anyOf: [{ required: ['username'] }, { required: ['user'] }, { required: ['usernames'] }] },
		],
	},
	additionalProperties: false,
});

API.v1.post(
	'channels.invite',
	{
		summary: 'Add Users to Channel',
		tags: ['Channels'],
		description: `Add a user or bulk users to a channel.

For a user to invite other users, they must match at least one of the following premises:
- The user is a member of the channel and has the \`add-user-to-joined-room\` (Add user to any joined channel) permission.
- The user has the \`add-user-to-any-c-room\` (Add user to any public channel) permission.

You can identify the channel by \`roomId\` or \`roomName\`, and the users either by ID (\`userId\`, \`userIds\`) or by username (\`username\`, \`user\`, \`usernames\`). You cannot mix IDs and usernames in the same request.

Users that do not exist are skipped and the valid users are invited. If none of the users you provide exist, the request fails with \`invalid-user-invite-list\`. Users who are already members of the channel are ignored, and the request still succeeds.

### Changelog

| Version | Description               |
| ------- | ------------------------- |
| 9.0.0   | Added the \`userIds\` and \`usernames\` parameters to invite multiple users in one request. |
| 0.48.0  | Added                  |`,
		examples: {
			body: {
				'Invite by ID': {
					value: {
						roomId: 'nSYqWzZ4GsKTX4dyK',
						userId: 'ByehQjC44FwMeiLbX',
					},
				},
				'Invite multiple users by ID': {
					value: {
						roomId: 'nSYqWzZ4GsKTX4dyK',
						userIds: ['ByehQjC44FwMeiLbX', 'Wq3kLm8TzR2vNpX5d'],
					},
				},
				'Invite multiple users by username': {
					value: {
						roomName: 'general',
						usernames: ['john.doe', 'jane.doe'],
					},
				},
			},
			response: {
				200: {
					'Add bulk users': {
						value: {
							channel: {
								_id: 'nSYqWzZ4GsKTX4dyK',
								fname: 'testing',
								_updatedAt: '2026-11-02T20:32:22.790Z',
								name: 'testing',
								t: 'c',
								msgs: 2,
								usersCount: 3,
								u: {
									_id: 'uXquEbv7EkGHfBLa3',
									username: 'admin',
									name: 'Admin',
								},
								ts: '2026-11-02T20:32:22.614Z',
								ro: false,
								default: false,
								sysMes: true,
							},
							success: true,
						},
					},
					'Add a user': {
						value: {
							channel: {
								_id: 'nSYqWzZ4GsKTX4dyK',
								fname: 'testing',
								_updatedAt: '2026-11-02T20:32:22.790Z',
								name: 'testing',
								t: 'c',
								msgs: 1,
								usersCount: 2,
								u: {
									_id: 'uXquEbv7EkGHfBLa3',
									username: 'admin',
									name: 'Admin',
								},
								ts: '2026-11-02T20:32:22.614Z',
								ro: false,
								default: false,
								sysMes: true,
							},
							success: true,
						},
					},
				},
				400: {
					'IDs and Usernames Combined': {
						value: {
							success: false,
							errorType: 'error-invalid-params',
							error: 'must NOT be valid',
						},
					},
					'User parameter required': {
						value: {
							success: false,
							error: 'Please provide "userId" or "username" or "userIds" or "usernames" as param [error-users-params-not-provided]',
							errorType: 'error-users-params-not-provided',
						},
					},
					'Not allowed': {
						value: {
							success: false,
							error: 'Not allowed [error-not-allowed]',
							errorType: 'error-not-allowed',
							details: {
								method: 'addUsersToRoom',
							},
						},
					},
					'No users to invite': {
						value: {
							success: false,
							error: 'invalid-user-invite-list',
							errorType: 'Cannot invite if no users are provided',
						},
					},
				},
			},
		},
		authRequired: true,
		body: channelsInviteBody,
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		if (invitesByRawUsername(findResult)) {
			const users = await getUsernameListFromParams(this.bodyParams);

			await addUsersToRoomMethod(this.userId, { rid: findResult._id, users }, this.user);

			return API.v1.success({
				channel: await findChannelByIdOrName({ params: this.bodyParams, userId: this.userId }),
			});
		}

		const users = await getUserListFromParams(this.bodyParams);

		if (!users.length) {
			return API.v1.failure('invalid-user-invite-list', 'Cannot invite if no users are provided');
		}

		await addUsersToRoomMethod(this.userId, { rid: findResult._id, users: users.map((u) => u.username).filter(isTruthy) }, this.user);

		return API.v1.success({
			channel: await findChannelByIdOrName({ params: this.bodyParams, userId: this.userId }),
		});
	},
);

API.v1.get(
	'channels.list',
	{
		summary: 'Get Channel List',
		tags: ['Channels'],
		description: `Lists all the channels in the workspace. Any of the following permissions are required:
* \`view-c-room\`
* \`view-joined-room\`

### Changelog
| Version | Description                                  |
| ------- | -------------------------------------------- |
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 0.49.0  | Count and offset query parameters supported. |
| 0.48.0  | Added                                        |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							channels: [
								{
									_id: 'GENERAL',
									ts: '2024-02-14T14:34:49.365Z',
									t: 'c',
									name: 'general',
									usernames: [],
									msgs: 6,
									usersCount: 6,
									_updatedAt: '2024-03-26T17:40:18.321Z',
									u: {
										_id: 'rocket.cat',
										username: 'rocket.cat',
										name: 'Rocket.Cat',
									},
									default: true,
								},
								{
									_id: '65fd8a6bf581e473b56471ba',
									fname: 'test-channel',
									_updatedAt: '2024-03-22T13:40:59.620Z',
									customFields: {},
									topic: '',
									broadcast: false,
									encrypted: false,
									name: 'test-channel',
									t: 'c',
									msgs: 0,
									usersCount: 1,
									u: {
										_id: 'GdEsNbLxzoBgG8XoQ',
										username: 'apiadmin',
										name: 'apiadmin',
									},
									ts: '2024-03-22T13:40:59.577Z',
									ro: false,
									default: false,
									sysMes: true,
								},
							],
							count: 2,
							offset: 0,
							total: 3,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			_id: 'Only returns the channel with this room ID.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: `Sort the channels in ascending (\`1\`) or descending (\`-1\`) order. The value must be entered as a JSON object. The options are as follows:
 * \`name\`: Sort by the channel name. For example, \`sort={"name":1}\` (this is the default sorting mechanism).
 * \`ts\`: Sort by channel creation timestamp. For example, \`sort={"ts":-1}\`
 * \`usersCount\`: Sort by the number of users in the channel. For example, \`sort={"usersCount":1}\``,
		},
		authRequired: true,
		permissionsRequired: {
			GET: { permissions: ['view-c-room', 'view-joined-room'], operation: 'hasAny' },
		},
		query: isChannelsListProps,
		response: {
			200: channelsListResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();
		const hasPermissionToSeeAllPublicChannels = await hasPermissionAsync(this.user, 'view-c-room');

		const { _id } = this.queryParams;

		const ourQuery: Filter<IRoom> = {
			...(_id ? { _id } : {}),
			t: 'c',
		};

		if (!hasPermissionToSeeAllPublicChannels) {
			const roomIds = (
				await Subscriptions.findByUserIdAndType(this.userId, 'c', {
					projection: { rid: 1 },
				}).toArray()
			).map((s) => s.rid);
			ourQuery._id = { $in: roomIds };
		}

		// teams filter - I would love to have a way to apply this filter @ db level :(
		const ids = (await Subscriptions.findByUserId(this.userId, { projection: { rid: 1 } }).toArray()).map((item) => item.rid);

		ourQuery.$or = [
			{
				teamId: {
					$exists: false,
				},
			},
			{
				teamId: {
					$exists: true,
				},
				_id: {
					$in: ids,
				},
			},
		];

		const { cursor, totalCount } = Rooms.findPaginated(ourQuery, {
			sort: sort || { name: 1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [channels, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			channels: await Promise.all(channels.map((room) => composeRoomWithLastMessage(room, this.userId))),
			count: channels.length,
			offset,
			total,
		});
	},
);

// list.joined lists the caller's joined channels and ignores any room target, but existing clients
// still pass roomId/roomName, so accept (and ignore) them alongside the standard pagination params.
const channelsListJoinedQuery = ajvQuery.compile<{
	_id?: string;
	roomId?: string;
	roomName?: string;
	count?: number;
	offset?: number;
	sort?: string;
}>({
	type: 'object',
	properties: {
		_id: { type: 'string' },
		roomId: { type: 'string' },
		roomName: { type: 'string' },
		...paginationQueryProperties,
		sort: { type: 'string' },
	},
	required: [],
	additionalProperties: false,
});

API.v1.get(
	'channels.list.joined',
	{
		summary: 'Get List of Joined Channels',
		tags: ['Channels'],
		description: `Lists all the channels the authenticated user has joined. 
### Changelog
| Version | Description                                  |
| ------- | -------------------------------------------- |
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 0.62.0  | Add \`query\` parameter support.               |
| 0.49.0  | Count and offset query parameters supported. |
| 0.48.0  | Added                                        |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Example: {
						value: {
							channels: [
								{
									_id: 'ByehQjC44FwMeiLbX',
									name: 'invite-me',
									t: 'c',
									usernames: ['testing1'],
									msgs: 0,
									u: {
										_id: 'aobEdbYhXfu5hkeqG',
										username: 'testing1',
									},
									ts: '2016-12-09T15:08:58.042Z',
									ro: false,
									sysMes: true,
									_updatedAt: '2016-12-09T15:22:40.656Z',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			_id: 'Accepted for compatibility; not used by this endpoint.',
			roomId: 'Accepted for compatibility; not used by this endpoint.',
			roomName: 'Accepted for compatibility; not used by this endpoint.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: channelsListJoinedQuery,
		response: {
			200: channelsListResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const subs = await Subscriptions.findByUserIdAndTypes(this.userId, ['c'], { projection: { rid: 1 } }).toArray();
		const rids = subs.map(({ rid }) => rid).filter(Boolean);

		if (rids.length === 0) {
			return API.v1.success({
				channels: [],
				offset,
				count: 0,
				total: 0,
			});
		}

		const { cursor, totalCount } = Rooms.findPaginatedByTypeAndIds('c', rids, {
			sort: sort || { name: 1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [channels, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			channels: await Promise.all(channels.map((room) => composeRoomWithLastMessage(room, this.userId))),
			offset,
			count: channels.length,
			total,
		});
	},
);

const channelsMembersQuery = ajvQuery.compile<{
	roomId?: string;
	roomName?: string;
	filter?: string;
	status?: string[];
	offset?: number;
	count?: number;
	sort?: string;
}>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		roomName: { type: 'string' },
		filter: { type: 'string' },
		status: { type: 'array', items: { type: 'string' } },
		...paginationQueryProperties,
		sort: { type: 'string' },
	},
	anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
	additionalProperties: false,
});

// findUsersOfRoom returns a fixed projection (not a full IUser), so validate against the projected
// shape rather than $ref IUser (which would require createdAt/roles/type/active and reject real data).
const channelsMembersResponseSchema = ajv.compile<{ members: IUser[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		members: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					name: { type: 'string' },
					username: { type: 'string' },
					nickname: { type: 'string' },
					status: { type: 'string' },
					avatarETag: { type: 'string' },
					federated: { type: 'boolean' },
					_updatedAt: { type: 'string' },
				},
				required: ['_id'],
				additionalProperties: true,
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['members', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.members',
	{
		summary: 'Get Members of a Channel',
		tags: ['Channels'],
		description: `Lists all channel users. The list of elements a user can use to sort the list is limited. The current sortable element is: \`username\`.

If the channel is a broadcast channel, you need the \`view-broadcast-member-list\` permission.

### Changelog
| Version | Description                                  |
| ------- | -------------------------------------------- |
| 0.59.0  | Added                                        |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
				status: "['online', 'away']",
				filter: 'my-nickname',
				count: 50,
				offset: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							members: [
								{
									_id: 'rbAXPnMktTFbNpwtJ',
									username: 'roxie',
									status: 'offline',
									_updatedAt: '2023-09-24T22:27:33.610Z',
									name: 'test test',
									nickname: 'baby girl',
								},
								{
									_id: '5fRTXMt7DMJbpPJfh',
									username: 'test.test',
									status: 'offline',
									_updatedAt: '2023-09-16T08:33:38.123Z',
									name: 'Testtest',
									avatarETag: 'GFoEi6wv3uAxnzDcD',
									nickname: 'test.test',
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
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			status: "The user's status (search filter).",
			filter: 'Extra search filters to be applied to the fields defined in the `Accounts_SearchFields`setting.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: channelsMembersQuery,
		response: {
			200: channelsMembersResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({
			params: this.queryParams,
			checkedArchived: false,
		});

		if (!(await canAccessRoomAsync(findResult, { _id: this.userId }))) {
			return API.v1.forbidden();
		}

		if (findResult.broadcast && !(await hasPermissionAsync(this.user, 'view-broadcast-member-list', findResult._id))) {
			return API.v1.forbidden();
		}

		const { offset: skip, count: limit } = await getPaginationItems(this.queryParams);
		const { sort = {} } = await this.parseJsonQuery();

		const { status, filter } = this.queryParams;

		const hidden = await getUsersHiddenFrom(this.userId);

		const { cursor, totalCount } = await findUsersOfRoom({
			rid: findResult._id,
			...(status && { status: status as UserStatus[] }),
			hidden,
			skip,
			limit,
			filter,
			...(sort?.username && { sort: { username: sort.username } }),
		});

		const [members, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			members: redactHiddenUsers(members, hidden),
			count: members.length,
			offset: skip,
			total,
		});
	},
);

const channelsOnlineResponseSchema = ajv.compile<{ online: Pick<IUser, '_id' | 'username'>[] }>({
	type: 'object',
	properties: {
		online: {
			type: 'array',
			items: {
				type: 'object',
				properties: { _id: { type: 'string' }, username: { type: 'string' } },
				required: ['_id'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['online', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'channels.online',
	{
		summary: 'List Online Users in a Channel',
		tags: ['Channels'],
		description: `List all online users in a particular channel. 
### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Made the \`_id\` parameter required.       |
|0.52.0   | Added       |
|7.0.0   | Replaced \`query\` parameter with \`_id\` parameter       |`,
		examples: {
			query: {
				_id: '5HmCfpoB7jp2uibTC',
			},
			response: {
				200: {
					Example: {
						value: {
							online: [
								{
									_id: '47cRd58HnWwpqxhaZ',
									username: 'test',
								},
								{
									_id: 'BsxzC22xQ43taWdff',
									username: 'uniqueusername',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			_id: "The channel's id.",
		},
		authRequired: true,
		query: isChannelsOnlineProps,
		response: {
			200: channelsOnlineResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { _id } = this.queryParams;

		const room = await Rooms.findOneByIdAndType(_id, 'c');
		if (!room) {
			return API.v1.failure('Channel does not exists');
		}

		if (!(await canAccessRoomAsync(room, this.user))) {
			throw new ClientSafeError('error-not-allowed', 'Not Allowed');
		}

		const hidden = await getUsersHiddenFrom(this.userId);

		const online: Pick<IUser, '_id' | 'username'>[] = filterHiddenUsers(
			await Users.findUsersNotOffline({
				projection: { username: 1 },
			}).toArray(),
			hidden,
		);

		const onlineInRoom = await Promise.all(
			online.map(async (user) => {
				const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id, {
					projection: { _id: 1, username: 1 },
				});
				if (subscription) {
					return {
						_id: user._id,
						username: user.username,
					};
				}
			}),
		);

		return API.v1.success({
			online: onlineInRoom.filter(isTruthy),
		});
	},
);

API.v1.post(
	'channels.removeModerator',
	{
		summary: 'Remove Channel Moderator',
		tags: ['Channels'],
		description: `Remove the \`moderator\` role from a user in a channel.

Permission required: \`set-moderator\`.

### Changelog

| Version | Description |
| ------- | ----------- |
|0.49.4  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'oCHkav5Zf6vmpu2W2',
					},
				},
			},
			response: {
				400: {
					'User is not a moderator': {
						value: {
							success: false,
							error: 'User is not a moderator [error-user-not-moderator]',
							errorType: 'error-user-not-moderator',
							details: {
								method: 'removeRoomModerator',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsModeratorsProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		const user = await getUserFromParams(this.bodyParams);

		await removeRoomModerator(this.userId, findResult._id, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'channels.removeOwner',
	{
		summary: 'Remove Channel Owner',
		tags: ['Channels'],
		description: `Remove the \`owner\` role from a user in a channel. 

Permission required:\`set-owner\`.

### Changelog

| Version | Description |
| ------- | ----------- |
|0.49.4  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'oCHkav5Zf6vmpu2W2',
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsModeratorsProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		const user = await getUserFromParams(this.bodyParams);

		await removeRoomOwner(this.userId, findResult._id, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'channels.rename',
	{
		summary: 'Rename a Channel',
		tags: ['Channels'],
		description: `Change the name of a channel. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
|0.48.0  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						name: 'newName',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'new-name',
								t: 'c',
								usernames: ['testing1'],
								msgs: 4,
								u: {
									_id: 'aobEdbYhXfu5hkeqG',
									username: 'testing1',
								},
								ts: '2016-12-09T15:08:58.042Z',
								ro: false,
								sysMes: true,
								_updatedAt: '2016-12-09T15:57:44.686Z',
							},
							success: true,
						},
					},
				},
				400: {
					'No permission': {
						value: {
							success: false,
							error: 'Editing room is not allowed [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
							details: {
								method: 'saveRoomSettings',
								action: 'Editing_room',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomSettingBody<{ roomId?: string; roomName?: string; name: string }>('name', { type: 'string' }),
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!this.bodyParams.name?.trim()) {
			return API.v1.failure('The bodyParam "name" is required');
		}

		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		if (findResult.name === this.bodyParams.name) {
			return API.v1.failure('The channel name is the same as what it would be renamed to.');
		}

		await saveRoomSettings(this.userId, findResult._id, 'roomName', this.bodyParams.name);

		return API.v1.success({
			channel: await findChannelByIdOrName({
				params: this.bodyParams,
				userId: this.userId,
			}),
		});
	},
);

API.v1.post(
	'channels.setCustomFields',
	{
		summary: 'Set Channel Custom Fields',
		tags: ['Channels'],
		description: `Sets the custom fields for a channel. Permission required: \`edit-room\`.

See the <a href='https://docs.rocket.chat/docs/custom-fields' target='_blank'>Configure Custom Fields for Users</a> document for configuration information.

### Changelog
| Version | Description |
| ------- | ----------- |
|0.62.0  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'GENERAL',
						customFields: {
							organization: 'tra-la-la',
						},
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							channel: {
								_id: 'WDuJLFkjwk6L7LdFC',
								fname: 'new',
								customFields: {
									organization: 'tra-la-la',
								},
								topic: '',
								broadcast: false,
								encrypted: false,
								name: 'new',
								t: 'c',
								msgs: 72,
								usersCount: 45,
								u: {
									_id: 'rbAXPnMktTFbNpwtJ',
									username: 'roxie',
								},
								ts: '2023-04-05T22:34:38.936Z',
								ro: false,
								default: false,
								sysMes: true,
								_updatedAt: '2023-09-27T05:24:34.363Z',
								lastMessage: {
									_id: 'mBfC3sbNhfwcL4AQu',
									rid: 'WDuJLFkjwk6L7LdFC',
									msg: 'It should be good',
									ts: '2023-09-16T07:37:59.691Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'test.test',
										name: 'test test',
									},
									_updatedAt: '2023-09-16T07:37:59.815Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'It should be good',
												},
											],
										},
									],
								},
								lm: '2023-09-16T07:37:59.691Z',
								announcement: 'Test out everything',
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomSettingBody<{ roomId?: string; roomName?: string; customFields: Record<string, unknown> }>('customFields', {
			type: 'object',
		}),
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!this.bodyParams.customFields || !(typeof this.bodyParams.customFields === 'object')) {
			return API.v1.failure('The bodyParam "customFields" is required with a type like object.');
		}

		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		await saveRoomSettings(this.userId, findResult._id, 'roomCustomFields', this.bodyParams.customFields);

		return API.v1.success({
			channel: await findChannelByIdOrName({ params: this.bodyParams, userId: this.userId }),
		});
	},
);

API.v1.post(
	'channels.setDefault',
	{
		summary: 'Set Default Channel',
		tags: ['Channels'],
		description: `Set whether the channel is a default channel or not. All new users will automatically join this channel. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
|0.66.0  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						default: true,
					},
				},
			},
			response: {
				200: {
					Example: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'testing0',
								t: 'c',
								msgs: 0,
								u: {
									_id: 'aiPqNoGkjpNDiRx6d',
									username: 'goose160',
								},
								ts: '2017-01-05T18:02:50.754Z',
								ro: true,
								sysMes: true,
								_updatedAt: '2017-01-05T19:02:24.429Z',
								usernames: ['goose160', 'graywolf336'],
								joinCodeRequired: true,
								muted: [],
								default: true,
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomSettingBody<{ roomId?: string; roomName?: string; default: boolean | string }>('default', { type: ['boolean', 'string'] }),
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (typeof this.bodyParams.default === 'undefined') {
			return API.v1.failure('The bodyParam "default" is required', 'error-channels-setdefault-is-same');
		}

		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		if (findResult.default === this.bodyParams.default) {
			return API.v1.failure(
				'The channel default setting is the same as what it would be changed to.',
				'error-channels-setdefault-missing-default-param',
			);
		}

		await saveRoomSettings(
			this.userId,
			findResult._id,
			'default',
			['true', '1'].includes(this.bodyParams.default.toString().toLowerCase()),
		);

		return API.v1.success({
			channel: await findChannelByIdOrName({ params: this.bodyParams, userId: this.userId }),
		});
	},
);

API.v1.post(
	'channels.setDescription',
	{
		summary: 'Set Channel Description',
		tags: ['Channels'],
		description: `Set the description for a channel. Permission required: \`edit-room\`.

### Changelog
| Version | Description |
| ------- | ----------- |
|0.48.4  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						description: 'Test out everything',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							description: 'Testing the room',
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomSettingBody<{ roomId?: string; roomName?: string; description: string }>('description', { type: 'string' }),
		response: {
			200: descriptionResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		if (findResult.description === this.bodyParams.description) {
			return API.v1.failure('The channel description is the same as what it would be changed to.');
		}

		await saveRoomSettings(this.userId, findResult._id, 'roomDescription', this.bodyParams.description || '');

		return API.v1.success({
			description: this.bodyParams.description || '',
		});
	},
);

API.v1.post(
	'channels.setPurpose',
	{
		summary: 'Set Channel Purpose',
		tags: ['Channels'],
		description: `Set the purpose or description of the channel.
It is the same as Set Channel Description. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
|0.48.0  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						purpose: 'greetings',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							purpose: 'greetings',
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomSettingBody<{ roomId?: string; roomName?: string; purpose: string }>('purpose', { type: 'string' }),
		response: {
			200: purposeResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		if (findResult.description === this.bodyParams.purpose) {
			return API.v1.failure('The channel purpose (description) is the same as what it would be changed to.');
		}

		await saveRoomSettings(this.userId, findResult._id, 'roomDescription', this.bodyParams.purpose || '');

		return API.v1.success({
			purpose: this.bodyParams.purpose || '',
		});
	},
);

API.v1.post(
	'channels.setTopic',
	{
		summary: 'Set Channel Topic',
		tags: ['Channels'],
		description: `Set the topic for a channel. Permission required: \`edit-room\`.

### Changelog
| Version | Description |
| ------- | ----------- |
|0.13.0  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						topic: 'Discuss all of the testing',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							topic: 'Discuss all of the testing',
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomSettingBody<{ roomId?: string; roomName?: string; topic: string }>('topic', { type: 'string' }),
		response: {
			200: topicResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		if (findResult.topic === this.bodyParams.topic) {
			return API.v1.failure('The channel topic is the same as what it would be changed to.');
		}

		await saveRoomSettings(this.userId, findResult._id, 'roomTopic', this.bodyParams.topic || '');

		return API.v1.success({
			topic: this.bodyParams.topic || '',
		});
	},
);

API.v1.post(
	'channels.setType',
	{
		summary: 'Set Channel Type',
		tags: ['Channels'],
		description: `Set the channel type. The channel type can be either \`c\` (public) or \`p\` (private). The following permissions are required:
* \`create-c\`: To change a private group to a public channel.
* \`create-p\`: To change a public channel to a private room.

For ABAC-managed private rooms, changing the type from \`p\` to \`c\` is rejected with \`error-action-not-allowed\`.
When the type changes to \`c\` (public) and the room has ABAC attributes, all ABAC attributes on the room are cleared as part of the conversion.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.5.0   | Added ABAC behavior for \`p\` -> \`c\`: ABAC-managed private rooms are rejected, and successful conversions to public clear room ABAC attributes. |
| 0.49.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						type: 'p',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'testing0',
								t: 'p',
								msgs: 0,
								u: {
									_id: 'aiPqNoGkjpNDiRx6d',
									username: 'goose160',
								},
								ts: '2017-01-05T18:02:50.754Z',
								ro: false,
								sysMes: true,
								_updatedAt: '2017-01-05T19:02:24.429Z',
								usernames: ['goose160', 'graywolf336'],
								joinCodeRequired: true,
								muted: [],
							},
							success: true,
						},
					},
				},
				400: {
					'ABAC-managed room conversion blocked': {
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
				},
			},
		},
		authRequired: true,
		body: roomSettingBody<{ roomId?: string; roomName?: string; type: string }>('type', { type: 'string' }),
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!this.bodyParams.type?.trim()) {
			return API.v1.failure('The bodyParam "type" is required');
		}

		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		if (findResult.t === this.bodyParams.type) {
			return API.v1.failure('The channel type is the same as what it would be changed to.');
		}

		await saveRoomSettings(this.userId, findResult._id, 'roomType', this.bodyParams.type as RoomType);

		const room = await Rooms.findOneById(findResult._id, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			return API.v1.failure('The channel does not exist');
		}

		return API.v1.success({
			channel: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

API.v1.post(
	'channels.addLeader',
	{
		summary: 'Add Channel Leader',
		tags: ['Channels'],
		description: `Assign the role of \`leader\` to a channel member. See <a href='https://docs.rocket.chat/docs/room-roles' target='_blank'>Room Roles</a> for details about the roles.

Permission required: \`set-leader\`
### Changelog
| Version | Description               |
| ------- | ------------------------- |
| 0.75.0   | Added                    |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'WDuJLFkjwk6L7LdFC',
						userId: 'b66oZ8i9pkeSko33v',
					},
				},
			},
			response: {
				400: {
					'User is a leader': {
						value: {
							success: false,
							error: 'User is already a leader [error-user-already-leader]',
							errorType: 'error-user-already-leader',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsModeratorsProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		const user = await getUserFromParams(this.bodyParams);

		await addRoomLeader(this.userId, findResult._id, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'channels.removeLeader',
	{
		summary: 'Remove Channel  Leader',
		tags: ['Channels'],
		description: `Remove the \`leader\` role from a user in a channel. 

Permission required: \`set-leader\` .

### Changelog

| Version | Description |
| ------- | ----------- |
|0.75.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'oCHkav5Zf6vmpu2W2',
					},
				},
			},
			response: {
				400: {
					'User is not a leader': {
						value: {
							success: false,
							error: 'User is not a leader [error-user-not-leader]',
							errorType: 'error-user-not-leader',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isChannelsModeratorsProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		const user = await getUserFromParams(this.bodyParams);

		await removeRoomLeader(this.userId, findResult._id, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'channels.setJoinCode',
	{
		summary: 'Set Channel Join Code',
		tags: ['Channels'],
		description: `Set the code required to join the channel. If it is set, users must use the join code to successfully join the channel. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
|0.49.0  | Added        |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						joinCode: '87hsyi9',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							channel: {
								_id: 'WDuJLFkjwk6L7LdFC',
								fname: 'new',
								customFields: {
									organization: 'tra-la-la',
								},
								topic: '',
								broadcast: false,
								encrypted: false,
								name: 'new',
								t: 'c',
								msgs: 73,
								usersCount: 45,
								u: {
									_id: 'rbAXPnMktTFbNpwtJ',
									username: 'roxie',
								},
								ts: '2023-04-05T22:34:38.936Z',
								ro: false,
								default: true,
								sysMes: true,
								_updatedAt: '2023-09-27T05:40:39.687Z',
								lastMessage: {
									_id: 'mBfC3sbNhfwcL4AQu',
									rid: 'WDuJLFkjwk6L7LdFC',
									msg: 'It should be good',
									ts: '2023-09-16T07:37:59.691Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'test.test',
										name: 'test test',
									},
									_updatedAt: '2023-09-16T07:37:59.815Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'It should be good',
												},
											],
										},
									],
								},
								lm: '2023-09-16T07:37:59.691Z',
								announcement: 'Test out everything',
								description: 'Testing the room',
								joinCodeRequired: true,
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomSettingBody<{ roomId?: string; roomName?: string; joinCode: string }>('joinCode', { type: 'string' }),
		response: {
			200: channelResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!this.bodyParams.joinCode?.trim()) {
			return API.v1.failure('The bodyParam "joinCode" is required');
		}

		const findResult = await findChannelByIdOrName({ params: this.bodyParams });

		await saveRoomSettings(this.userId, findResult._id, 'joinCode', this.bodyParams.joinCode);

		return API.v1.success({
			channel: await findChannelByIdOrName({ params: this.bodyParams, userId: this.userId }),
		});
	},
);

const channelsAnonymousReadQuery = ajvQuery.compile<{
	roomId?: string;
	roomName?: string;
	offset?: number;
	count?: number;
	sort?: string;
}>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		roomName: { type: 'string' },
		...paginationQueryProperties,
		sort: { type: 'string' },
	},
	anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
	additionalProperties: false,
});

API.v1.get(
	'channels.anonymousread',
	{
		summary: 'Read Channel Messages Anonymously',
		tags: ['Channels'],
		description: `Fetch the messages in a public channel to an anonymous user. You must enable \`Accounts_AllowAnonymousRead\` <a href="https://docs.rocket.chat/docs/accounts" target="_blank">setting</a> in the workspace.

### Changelog
| Version | Description               |
| ------- | ------------------------- |
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 1.2.0   | Added                     |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							messages: [
								{
									_id: 'xadufzmxzYQp4H9py',
									alias: 'test',
									msg: 'Example message',
									attachments: [],
									parseUrls: true,
									bot: {
										i: 'MnQyfhWt5LqZotyfc',
									},
									groupable: false,
									ts: '2018-10-05T01:10:47.524Z',
									u: {
										_id: 'rocket.cat',
										username: 'rocket.cat',
										name: 'Rocket.Cat',
									},
									rid: 'GENERAL',
									_updatedAt: '2018-10-05T13:42:51.163Z',
									reactions: {
										':grin:': {
											usernames: ['marco.zoo'],
										},
									},
									mentions: [],
									channels: [],
									starred: {
										_id: 'KPkEYwKKBKZnEEPpt',
									},
								},
								{
									_id: 'id-1538701845987',
									rid: 'GENERAL',
									msg: 'This message was edited via API',
									alias: 'Gruggy',
									emoji: ':smirk:',
									avatar: 'http://res.guggy.com/logo_128.png',
									attachments: [
										{
											collapsed: false,
											color: '#ff0000',
											text: 'Yay for gruggy!',
											ts: '2016-12-09T16:53:06.761Z',
											message_link: 'https://google.com',
											thumb_url: 'http://res.guggy.com/logo_128.png',
											author_name: 'Bradley Hilton',
											author_link: 'https://rocket.chat/',
											author_icon: 'https://avatars.githubusercontent.com/u/850391?v=3',
											title: 'Attachment Example',
											title_link: 'https://youtube.com',
											title_link_download: true,
											image_url: 'http://res.guggy.com/logo_128.png',
											audio_url: 'http://www.w3schools.com/tags/horse.mp3',
											video_url: 'http://www.w3schools.com/tags/movie.mp4',
											fields: [
												{
													short: true,
													title: 'Test',
													value: 'Testing out something or other',
												},
												{
													short: true,
													title: 'Another Test',
													value: '<a href="https://google.com" target="_blank">Link</a> something and this and that.',
												},
											],
										},
									],
									ts: '2018-10-05T01:10:45.994Z',
									u: {
										_id: 'rocketchat.internal.admin.test',
										username: 'rocketchat.internal.admin.test',
										name: 'RocketChat Internal Admin Test',
									},
									_updatedAt: '2018-10-05T01:10:47.064Z',
									editedBy: {
										_id: 'rocketchat.internal.admin.test',
										username: 'rocketchat.internal.admin.test',
									},
									editedAt: '2018-10-05T01:10:46.384Z',
									reactions: {
										':smile:': {
											usernames: ['rocketchat.internal.admin.test'],
										},
										':squid:': {
											usernames: ['rocketchat.internal.admin.test'],
										},
										':bee:': {
											usernames: ['rocketchat.internal.admin.test'],
										},
										':ant:': {
											usernames: ['rocketchat.internal.admin.test'],
										},
									},
									mentions: [],
									channels: [],
									urls: [],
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
							error: 'The required "roomId" or "roomName" param provided does not match any channel [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authOrAnonRequired: true,
		query: channelsAnonymousReadQuery,
		response: {
			200: channelsMessagesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const findResult = await findChannelByIdOrName({
			params: this.queryParams,
			checkedArchived: false,
		});
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const ourQuery = { rid: findResult._id };

		if (!settings.get<boolean>('Accounts_AllowAnonymousRead')) {
			throw new ClientSafeError('error-not-allowed', 'Enable "Allow Anonymous Read"', {
				method: 'channels.anonymousread',
			});
		}

		// Public rooms of private teams should be accessible only by team members
		if (findResult.teamId) {
			const team = await Team.getOneById(findResult.teamId);
			if (team?.type === TeamType.PRIVATE) {
				if (!this.userId || !(await canAccessRoomAsync(findResult, { _id: this.userId }))) {
					return API.v1.notFound('Room not found');
				}
			}
		}

		const { cursor, totalCount } = Messages.findPaginated(ourQuery, {
			sort: sort || { ts: -1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [messages, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			messages: await normalizeMessagesForUser(messages, this.userId || ''),
			count: messages.length,
			offset,
			total,
		});
	},
);
