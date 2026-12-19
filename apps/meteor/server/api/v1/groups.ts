import { AbacContractError, AbacErrorCode } from '@rocket.chat/abac';
import { Team, isClientSafeError, ClientSafeError } from '@rocket.chat/core-services';
import {
	type IIntegration,
	type IMessage,
	type ITeam,
	type IUploadWithUser,
	type IUser,
	type IRoom,
	type RoomType,
	type UserStatus,
} from '@rocket.chat/core-typings';
import { Integrations, Messages, Rooms, Subscriptions, Uploads, Users } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	isGroupsConvertToTeamProps,
	isGroupsCountersProps,
	isGroupsCreateProps,
	isGroupsDeleteProps,
	isGroupsFilesProps,
	isGroupsHistoryProps,
	isGroupsInfoProps,
	isGroupsInviteProps,
	isGroupsListProps,
	isGroupsModeratorsProps,
	isGroupsOnlineProps,
	isGroupsRolesProps,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { isTruthy } from '@rocket.chat/tools';
import type { Filter } from 'mongodb';

import { canAccessRoomAsync, roomAccessAttributes } from '../../lib/authorization';
import { hasAllPermissionAsync, hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { eraseRoom } from '../../lib/eraseRoom';
import { findUsersOfRoom } from '../../lib/findUsersOfRoom';
import { mountIntegrationQueryBasedOnPermissions } from '../../lib/integrations/lib/mountQueriesBasedOnPermission';
import { openRoom } from '../../lib/openRoom';
import { invitesByRawUsername } from '../../lib/rooms/invitesByRawUsername';
import { toAbacAttributeDefinitions } from '../../lib/rooms/toAbacAttributeDefinitions';
import { getUsersHiddenFrom, filterHiddenUsers, redactHiddenUsers } from '../../lib/statusVisibility/hiddenUsers';
import { normalizeMessagesForUser } from '../../lib/utils/lib/normalizeMessagesForUser';
import { getChannelHistory } from '../../meteor-methods/messages/getChannelHistory';
import { addAllUserToRoomFn } from '../../meteor-methods/rooms/addAllUserToRoom';
import { addRoomLeader } from '../../meteor-methods/rooms/addRoomLeader';
import { addRoomModerator } from '../../meteor-methods/rooms/addRoomModerator';
import { addRoomOwner } from '../../meteor-methods/rooms/addRoomOwner';
import { addUsersToRoomMethod } from '../../meteor-methods/rooms/addUsersToRoom';
import { executeArchiveRoom } from '../../meteor-methods/rooms/archiveRoom';
import { createPrivateGroupMethod } from '../../meteor-methods/rooms/createPrivateGroup';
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
import { addUserAndThumbnailToFiles } from '../lib/addUserAndThumbnailToFiles';
import { composeRoomWithLastMessage } from '../lib/composeRoomWithLastMessage';
import { getPaginationItems } from '../lib/getPaginationItems';
import { getUserFromParams, getUserListFromParams, getUsernameListFromParams } from '../lib/getUserFromParams';

async function getRoomFromParams(params: { roomId?: string } | { roomName?: string }): Promise<IRoom> {
	if (
		(!('roomId' in params) && !('roomName' in params)) ||
		('roomId' in params && !params.roomId && 'roomName' in params && !(params as { roomName?: string }).roomName)
	) {
		throw new ClientSafeError('error-room-param-not-provided', 'The parameter "roomId" or "roomName" is required');
	}

	const roomOptions = {
		projection: {
			...roomAccessAttributes,
			t: 1,
			ro: 1,
			name: 1,
			fname: 1,
			prid: 1,
			archived: 1,
			broadcast: 1,
		},
	};

	const room = await (() => {
		if ('roomId' in params) {
			return Rooms.findOneById(params.roomId || '', roomOptions);
		}
		if ('roomName' in params) {
			return Rooms.findOneByName(params.roomName || '', roomOptions);
		}
	})();

	if (room?.t !== 'p') {
		throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
	}

	return room;
}

// Returns the private group subscription IF found otherwise it will return the failure of why it didn't. Check the `statusCode` property
async function findPrivateGroupByIdOrName({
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
	userId: string;
	checkedArchived?: boolean;
}): Promise<{
	rid: string;
	open: boolean;
	ro: boolean;
	t: string;
	name: string;
	broadcast: boolean;
}> {
	const room = await getRoomFromParams(params);

	const user = await Users.findOneById(userId, { projection: { username: 1, roles: 1, abacAttributes: 1 } });

	if (!room || !user || !(await canAccessRoomAsync(room, user))) {
		throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
	}

	// discussions have their names saved on `fname` property
	const roomName = room.prid ? room.fname : room.name;

	if (checkedArchived && room.archived) {
		throw new ClientSafeError('error-room-archived', `The private group, ${roomName}, is archived`);
	}

	const sub = await Subscriptions.findOneByRoomIdAndUserId(room._id, userId, { projection: { open: 1 } });

	return {
		rid: room._id,
		open: Boolean(sub?.open),
		ro: Boolean(room.ro),
		t: room.t,
		name: roomName ?? '',
		broadcast: Boolean(room.broadcast),
	};
}

const groupResponseSchema = ajv.compile<{ group: IRoom }>({
	type: 'object',
	properties: {
		group: { $ref: '#/components/schemas/IRoom' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['group', 'success'],
	additionalProperties: false,
});

const groupCreateResponseSchema = ajv.compile<{ group: IRoom; skippedMembers?: string[] }>({
	type: 'object',
	properties: {
		group: { $ref: '#/components/schemas/IRoom' },
		skippedMembers: { type: 'array', items: { type: 'string' } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['group', 'success'],
	additionalProperties: false,
});

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

// Inline body validator: a room target (roomId or roomName) plus optional user/extra fields.
const roomTargetBody = <T>(extra: Record<string, Record<string, unknown>> = {}, required: string[] = []) =>
	ajv.compile<T>({
		type: 'object',
		properties: {
			roomId: { type: 'string' },
			roomName: { type: 'string' },
			...extra,
		},
		required,
		oneOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
		additionalProperties: false,
	});

const roomUserBody = <T>() => roomTargetBody<T>({ userId: { type: 'string' }, username: { type: 'string' }, user: { type: 'string' } });

const stringFieldResponseSchema = <T>(field: 'description' | 'purpose' | 'topic' | 'announcement') =>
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
const announcementResponseSchema = stringFieldResponseSchema<{ announcement: string }>('announcement');

API.v1.post(
	'groups.addAll',
	{
		summary: 'Add All Users to Group',
		tags: ['Groups'],
		description: `Add all workspace users to the private channel. You can do this if you are a member of the private channel or have admin permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.55.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						activeUsersOnly: 'true',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							channel: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'groupname',
								t: 'p',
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
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any group [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; activeUsersOnly?: boolean | string | number }>({
			activeUsersOnly: { type: ['boolean', 'string', 'number'] },
		}),
		response: {
			200: groupResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { activeUsersOnly, ...params } = this.bodyParams;
		const findResult = await findPrivateGroupByIdOrName({
			params,
			userId: this.userId,
		});

		await addAllUserToRoomFn(this.userId, findResult.rid, activeUsersOnly === true || activeUsersOnly === 'true' || activeUsersOnly === 1);

		const room = await Rooms.findOneById(findResult.rid, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		return API.v1.success({
			group: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

API.v1.post(
	'groups.addModerator',
	{
		summary: 'Add Group Moderator',
		tags: ['Groups'],
		description: `Assign the \`moderator\` role to a user in a private channel. Learn more about roles from the <a href='https://docs.rocket.chat/docs/roles-in-rocketchat' target='_blank'>Roles in Rocket.Chat</a> document.

Permission required: \`set-moderator\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.49.4  | Added.      |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'nSYqWzZ4GsKTX4dyK',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any group [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomUserBody<{ roomId?: string; roomName?: string; userId?: string; username?: string; user?: string }>(),
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		const user = await getUserFromParams(this.bodyParams);

		await addRoomModerator(this.userId, findResult.rid, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'groups.addOwner',
	{
		summary: 'Add Group Owner',
		tags: ['Groups'],
		description: `Assign \`owner\` role for a user in the current private channel. Learn more about roles from the <a href='https://docs.rocket.chat/docs/roles-in-rocketchat' target='_blank'>Roles in Rocket.Chat</a> document.

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.49.4  | Added.      |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'nSYqWzZ4GsKTX4dyK',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any group [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomUserBody<{ roomId?: string; roomName?: string; userId?: string; username?: string; user?: string }>(),
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		const user = await getUserFromParams(this.bodyParams);

		await addRoomOwner(this.userId, findResult.rid, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'groups.addLeader',
	{
		summary: 'Add Group Leader',
		tags: ['Groups'],
		description: `Assign the \`leader\` role to a user in a private channel. Learn more about roles from the <a href='https://docs.rocket.chat/docs/roles-in-rocketchat' target='_blank'>Roles in Rocket.Chat</a> document.

Permission required:  \`set-leader\` 

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.58.0  | Added.      |`,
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
					'User is already a leader': {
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
		body: roomUserBody<{ roomId?: string; roomName?: string; userId?: string; username?: string; user?: string }>(),
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});
		const user = await getUserFromParams(this.bodyParams);

		await addRoomLeader(this.userId, findResult.rid, user._id);

		return API.v1.success();
	},
);

// Archives a private group only if it wasn't
API.v1.post(
	'groups.archive',
	{
		summary: 'Archive a Group',
		tags: ['Groups'],
		description: `Archive a private channel. You need the \`archive-room\` permission.

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 0.48.0  | Added       |`,
		examples: {
			response: {
				403: {
					'No permission': {
						value: {
							success: false,
							error: 'Not authorized [error-not-authorized]',
							errorType: 'error-forbidden',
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
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		await executeArchiveRoom(this.userId, findResult.rid);

		return API.v1.success();
	},
);

API.v1.post(
	'groups.close',
	{
		summary: 'Close Group',
		tags: ['Groups'],
		description: `Hides the private channel from the list of channels in the workspace sidebar, only if you're part of the group. It will reappear when someone sends a new message. You can search for hidden channels using the workspace **Directory**.

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
		examples: {
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any group [error-room-not-found]',
							errorType: 'error-room-not-found',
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
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
			checkedArchived: false,
		});

		if (!findResult.open) {
			return API.v1.failure(`The private group, ${findResult.name}, is already closed to the sender`);
		}

		await hideRoomMethod(this.userId, findResult.rid);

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
	'groups.counters',
	{
		summary: 'Get Group Counters',
		tags: ['Groups'],
		description: `Get the private channel information for the authenticated user. 

Permission required: \`view-room-administration\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.65.0  | Added       |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
			},
			response: {
				200: {
					Success: {
						value: {
							joined: true,
							members: 1,
							unreads: 1,
							unreadsFrom: '2018-02-18T21:51:20.091Z',
							msgs: 1,
							latest: '2018-02-23T17:20:17.345Z',
							userMentions: 0,
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any group [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			userId:
				'Counters for provided user ID (you need to have the `view-room-administration` permission for calling user). This parameter is optional',
		},
		authRequired: true,
		query: isGroupsCountersProps,
		response: {
			200: countersResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const access = await hasPermissionAsync(this.user, 'view-room-administration');
		const params = this.queryParams;
		let user = this.userId;
		let room;
		let unreads = null;
		let userMentions = null;
		let unreadsFrom = null;
		let joined = false;
		let msgs = null;
		let latest = null;
		let members = null;

		if (('roomId' in params && !params.roomId) || ('roomName' in params && !params.roomName)) {
			throw new ClientSafeError('error-room-param-not-provided', 'The parameter "roomId" or "roomName" is required');
		}

		if ('roomId' in params) {
			room = await Rooms.findOneById(params.roomId || '');
		} else if ('roomName' in params) {
			room = await Rooms.findOneByName(params.roomName || '');
		}

		if (room?.t !== 'p') {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		if (room.archived) {
			throw new ClientSafeError('error-room-archived', `The private group, ${room.name}, is archived`);
		}

		if (params.userId) {
			if (!access) {
				return API.v1.forbidden();
			}
			user = params.userId;
		}
		const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, user);
		const lm = room.lm ? room.lm : room._updatedAt;

		if (subscription?.open) {
			unreads = await Messages.countVisibleByRoomIdBetweenTimestampsInclusive(subscription.rid, subscription.ls || subscription.ts, lm);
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

// Create Private Group
API.v1.post(
	'groups.create',
	{
		summary: 'Create Group',
		tags: ['Groups'],
		description: `Create a new private channel, optionally including specified users. Refer to the <a href='https://docs.rocket.chat/docs/channels' target='_blank'>Channels</a> documents for information on the available room options.

The following permissions are required:
* \`create-p\`: This permission is required to create a private channel.
* \`create-team-group\`: This permission is required if you want to create a private channel from an existing team.
* \`create-abac-managed-room\`: This permission is required if you send \`abacAttributes\`.

While **Enforce ABAC across all workspace rooms** is on, new private channels must be ABAC-managed and carry every attribute listed in **Attributes required in all ABAC rooms**.

### Changelog
| Version | Description                                                                                 |
| ------- | ------------------------------------------------------------------------------------------- |
| 9.0.0   | Added the \`extraData.xmppFederated\` parameter.                                              |
| 9.0.0   | Added the \`abacAttributes\` parameter and the \`skippedMembers\` response field.               |
| 8.8.0   | Added support for enforcing end-to-end encryption when creating private rooms.             |
| 6.4.1   | Added \`excludeSelf\` param                                                                   |
| 0.35.0  | Added                                                                                       |`,
		examples: {
			body: {
				'Example': {
					value: {
						name: 'groupname',
						members: ['rocket.cat'],
						readOnly: true,
						excludeSelf: true,
						customFields: {
							type: 'default',
						},
						extraData: {
							broadcast: true,
							encrypted: true,
							teamId: '658441562dd9f928ad9951aa',
						},
					},
				},
				'ABAC-managed private channel': {
					value: {
						name: 'secret-projects',
						members: ['jane.doe', 'john.roe'],
						abacAttributes: {
							clearance: ['secret'],
						},
					},
				},
				'XMPP federated private channel': {
					value: {
						name: 'xmpp-private',
						extraData: {
							xmppFederated: true,
						},
					},
				},
			},
			response: {
				200: {
					'Success': {
						value: {
							group: {
								_id: 'NtR6RQ7NvzA9ejecX',
								name: 'testing',
								t: 'p',
								msgs: 0,
								u: {
									_id: 'aobEdbYhXfu5hkeqG',
									username: 'tester',
								},
								ts: '2016-12-09T16:53:06.761Z',
								ro: false,
								sysMes: true,
								_updatedAt: '2016-12-09T16:53:06.761Z',
							},
							success: true,
						},
					},
					'ABAC-managed private channel': {
						value: {
							group: {
								_id: '6720f1a3c4d5e6f7a8b9c0d1',
								name: 'secret-projects',
								t: 'p',
								msgs: 0,
								usersCount: 1,
								u: {
									_id: 'aB3dE5fG7hJ9kL1mN',
									username: 'jane.doe',
								},
								ts: '2026-10-28T15:20:11.402Z',
								ro: false,
								sysMes: true,
								_updatedAt: '2026-10-28T15:20:11.402Z',
								abacAttributes: [
									{
										key: 'department',
										values: ['engineering'],
									},
								],
							},
							skippedMembers: ['john.roe', 'max.poe'],
							success: true,
						},
					},
					'XMPP federated private channel': {
						value: {
							group: {
								_id: 'Hn4WcV8sQe2YtJ6aR',
								name: 'xmpp-private',
								t: 'p',
								msgs: 0,
								usersCount: 1,
								u: {
									_id: 'aobEdbYhXfu5hkeqG',
									username: 'tester',
								},
								ts: '2026-10-29T13:06:40.118Z',
								ro: false,
								sysMes: true,
								_updatedAt: '2026-10-29T13:06:40.190Z',
								xmppFederation: {
									version: 1,
									role: 'host-muc',
									muc: 'xmpp-private@conference.chat.example.com',
									origin: 'chat.example.com',
								},
							},
							success: true,
						},
					},
				},
				400: {
					'Name is required': {
						value: {
							success: false,
							error: 'Body param "name" is required',
						},
					},
					'Private room encryption is enforced': {
						value: {
							success: false,
							error: 'Workspace policy requires all private rooms to be encrypted. [error-encrypted-private-rooms-enforced]',
							errorType: 'error-encrypted-private-rooms-enforced',
						},
					},
					'ABAC not enabled': {
						value: {
							success: false,
							error: 'error-abac-not-enabled',
							errorType: 'error-abac-not-enabled',
						},
					},
					'ABAC attributes not allowed': {
						value: {
							success: false,
							error: 'error-abac-attributes-not-allowed',
							errorType: 'error-abac-attributes-not-allowed',
						},
					},
					'ABAC value not assignable': {
						value: {
							success: false,
							error: 'error-abac-attribute-not-assignable',
							errorType: 'error-abac-attribute-not-assignable',
							details: {
								cause: 'error-invalid-attribute-values',
								attributes: [
									{
										key: 'clearance',
										values: ['topsecret'],
									},
								],
							},
						},
					},
					'Creator does not meet the ABAC attributes': {
						value: {
							success: false,
							error: 'error-abac-creator-not-admitted',
							errorType: 'error-abac-creator-not-admitted',
							details: {
								cause: 'error-only-compliant-users-can-be-added-to-abac-rooms',
							},
						},
					},
					'Invalid ABAC attribute values': {
						value: {
							success: false,
							error: 'error-abac-invalid-attributes',
							errorType: 'error-abac-invalid-attributes',
							details: {
								cause: 'error-invalid-attribute-values',
							},
						},
					},
					'Required ABAC attributes missing': {
						value: {
							success: false,
							error: 'error-abac-attributes-required',
							errorType: 'error-abac-attributes-required',
						},
					},
					'XMPP federation not enabled': {
						value: {
							success: false,
							error: 'XMPP federation is not enabled [error-xmpp-federation-disabled]',
							errorType: 'error-xmpp-federation-disabled',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isGroupsCreateProps,
		response: {
			200: groupCreateResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (!this.bodyParams.name) {
			return API.v1.failure('Body param "name" is required');
		}

		const readOnly = typeof this.bodyParams.readOnly !== 'undefined' ? this.bodyParams.readOnly : false;

		if (this.bodyParams.abacAttributes && !settings.get('ABAC_Enabled')) {
			throw new AbacContractError(AbacErrorCode.NotEnabled);
		}

		try {
			const result = await createPrivateGroupMethod(
				this.user,
				this.bodyParams.name,
				this.bodyParams.members ? this.bodyParams.members : [],
				readOnly,
				this.bodyParams.customFields,
				this.bodyParams.extraData,
				this.bodyParams.excludeSelf ?? false,
				toAbacAttributeDefinitions(this.bodyParams.abacAttributes),
			);

			const room = await Rooms.findOneById(result.rid, { projection: API.v1.defaultFieldsToExclude });
			if (!room) {
				throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
			}

			return API.v1.success({
				group: await composeRoomWithLastMessage(room, this.userId),
				...(result.skippedMembers && { skippedMembers: result.skippedMembers }),
			});
		} catch (error: unknown) {
			if (isClientSafeError(error) && error.reason === 'error-not-allowed') {
				return API.v1.forbidden();
			}
			throw error;
		}
	},
);

API.v1.post(
	'groups.delete',
	{
		summary: 'Delete Group',
		tags: ['Groups'],
		description: `Delete a private room.

The following permissions are required: 
* \`delete-p\`: To delete a private channel.
* \`delete-team-group\`: To delete a private channel that is part of a team.

### Changelog
| Version | Description              |
| ------- | ------------------------ |
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 0.71.0  | Removed \`group\` property |
| 0.49.0  | Added                    |`,
		examples: {
			response: {
				403: {
					'No permission': {
						value: {
							success: false,
							error: 'Not allowed [error-not-allowed]',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isGroupsDeleteProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
			checkedArchived: false,
		});

		await eraseRoom(findResult.rid, this.user);

		return API.v1.success();
	},
);

// Uploads accept a client-supplied `fields` projection and store `content: null` for non-e2ee files,
// so items are partial and cannot be validated against $ref IUploadWithUser (required, non-null shape).
// Validate the array container strictly; leave item props open (only _id is guaranteed).
const groupsFilesResponseSchema = ajv.compile<{ files: IUploadWithUser[]; count: number; offset: number; total: number }>({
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
	'groups.files',
	{
		summary: 'Get Group Files',
		tags: ['Groups'],
		description: `Get all media files shared in a private channel.  

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 0.64.0  | Change userId to user object in response       |
| 0.59.0  | Added                                          |`,
		examples: {
			query: {
				roomName: 'general',
				roomId: 'dlpfuijw7ej',
				offset: 50,
				count: 50,
				typeGroup: 'images',
				name: 'logo',
			},
			response: {
				200: {
					Example: {
						value: {
							files: [
								{
									_id: 'S78TNnvaWGwdYRaCD',
									name: 'images.jpeg',
									size: 9778,
									type: 'image/jpeg',
									rid: 'GENERAL',
									description: '',
									store: 'GridFS:Uploads',
									complete: true,
									uploading: false,
									extension: 'jpeg',
									progress: 1,
									user: {
										_id: 'ksKsKmrjvxzkzxkww',
										username: 'rocket.cat',
										name: 'Rocket Cat',
									},
									_updatedAt: '2018-03-08T14:47:37.003Z',
									instanceId: 'uZG54xuoKauKHykbQ',
									etag: 'jPaviS9qG22xC5sDC',
									path: '/file-upload/S78TNnvaWGwdYRaCD/images.jpeg',
									token: '28cAb868d9',
									uploadedAt: '2018-03-08T14:47:37.295Z',
									url: '/file-upload/S78TNnvaWGwdYRaCD/images.jpeg',
								},
							],
							count: 1,
							offset: 0,
							total: 1,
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
 must match exactly one schema in oneOf `,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			onlyConfirmed: 'When truthy, only returns confirmed files, leaving out files that still have an expiration date.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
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
		query: isGroupsFilesProps,
		response: {
			200: groupsFilesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { typeGroup, name, roomId, roomName, onlyConfirmed } = this.queryParams;

		const findResult = await findPrivateGroupByIdOrName({
			params: roomId ? { roomId } : { roomName },
			userId: this.userId,
			checkedArchived: false,
		});

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const filter = {
			rid: findResult.rid,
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
			files: await addUserAndThumbnailToFiles(files),
			count: files.length,
			offset,
			total,
		});
	},
);

// Loose query validator (mirrors channels.getIntegrations): coerces query scalars and accepts pagination/parseJsonQuery params.
const groupsGetIntegrationsQuery = ajvQuery.compile<{
	roomId?: string;
	roomName?: string;
	includeAllPrivateGroups?: string;
	offset?: number;
	count?: number;
	sort?: string;
}>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		roomName: { type: 'string' },
		includeAllPrivateGroups: { type: 'string' },
		...paginationQueryProperties,
		sort: { type: 'string' },
	},
	anyOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
	additionalProperties: false,
});

const groupsGetIntegrationsResponseSchema = ajv.compile<{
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
	'groups.getIntegrations',
	{
		summary: 'Get Group Integrations',
		tags: ['Groups'],
		description: `Retrieves the integrations that the group/channel has. At least one of the following integration permissions is required:
* \`manage-incoming-integrations\`
* \`manage-own-incoming-integrations\`
* \`manage-outgoing-integrations\`
* \`manage-own-outgoing-integrations\`

It will return the integrations based on the user's permission. 
### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`fields\` and \`query\` parameters. Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when refused.       |
| 1.1.0  | Separate permissions in incoming and outgoing. |
| 0.49.0 | Added                                          |`,
		examples: {
			query: {
				roomId: '6731de043b74d3c57d334d0c',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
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
									script: `const config = {
    color: '#ffffff'
};

class Script {
    prepare_outgoing_request({ request }) {
        const trigger = request.data.trigger_word + ' ';
        const phrase = request.data.text.replace(trigger, '');
        request.headers['Content-Type']='application/json';
        request.headers['apiKey']=request.data.token;
        return {
            url: request.url,
            headers: request.headers,
            data: {format: 'gif', sentence: phrase},
            method: 'POST'
        };
    }

    process_outgoing_response({ request, response }) {
        if(response.content.gif) {
            return {
                content: {
                    attachments: [
                        {
                            image_url: response.content.gif,
                            color: ((config['color'] != '') ? '#' + config['color'].replace('#', '') : '#ffffff')
                        }
                    ]
                }
            };
        } else {
            return {
                content: {
                    text: 'Sorry I don\\'t have a photo for you :disappointed_relieved:'
                }
            };
        }
    }
}`,
									scriptEnabled: true,
									impersonateUser: false,
									scriptCompiled:
										"function _classCallCheck(instance,Constructor){if(!(instance instanceof Constructor)){throw new TypeError('Cannot call a class as a function')}}var config={color:'#ffffff'};var Script=function(){function Script(){_classCallCheck(this,Script)}Script.prototype.prepare_outgoing_request=function prepare_outgoing_request(_ref){var request=_ref.request;var trigger=request.data.trigger_word+' ';var phrase=request.data.text.replace(trigger,'');request.headers['Content-Type']='application/json';request.headers['apiKey']=request.data.token;return{url:request.url,headers:request.headers,data:{format:'gif',sentence:phrase},method:'POST'}};Script.prototype.process_outgoing_response=function process_outgoing_response(_ref2){var request=_ref2.request;var response=_ref2.response;if(response.content.gif){return{content:{attachments:[{image_url:response.content.gif,color:config['color']!=''?'#'+config['color'].replace('#',''):'#ffffff'}]}}}else{return{content:{text:'Sorry I don\\'t have a photo for you :disappointed_relieved:'}}}};return Script}();",
									scriptError: '',
									type: 'webhook-outgoing',
									userId: 'rocket.cat',
									channel: ['#private-group-name'],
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
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
				},
				403: {
					'Example 2': {
						value: {
							success: false,
							error: 'User does not have the permissions required for this action',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			includeAllPrivateGroups: 'Set to `false` to leave out integrations that target all private groups; defaults to `true`.',
			roomName: 'Name of the private group; an alternative to `roomId`.',
			roomId: `Enter the private channel's ID. Alternatively, you can enter the room name using the \`roomName\` query parameter. You can find the IDs by using any of the following endpoints:
* <a href='https://docs.rocket.chat/apidocs/get-list-of-user-groups' target='_blank'>Get List of User Groups</a>: This endpoint returns all private channels in the workspace, if you have the required permissions to view them.
* <a href='https://docs.rocket.chat/apidocs/get-groups' target='_blank'>Get Groups</a>: This endpoint returns the private channels that you are a member of.`,
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: groupsGetIntegrationsQuery,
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
			200: groupsGetIntegrationsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.queryParams,
			userId: this.userId,
			checkedArchived: false,
		});

		let includeAllPrivateGroups = true;
		if (this.queryParams.includeAllPrivateGroups) {
			includeAllPrivateGroups = this.queryParams.includeAllPrivateGroups === 'true';
		}

		const channelsToSearch = [`#${findResult.name}`];
		if (includeAllPrivateGroups) {
			channelsToSearch.push('all_private_groups');
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields: projection } = await this.parseJsonQuery();

		const ourQuery = Object.assign(
			{},
			{ channel: { $in: channelsToSearch } },
			await mountIntegrationQueryBasedOnPermissions(this.userId),
		) as Filter<IIntegration>;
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

const groupsHistoryResponseSchema = ajv.compile<{ messages: IMessage[]; firstUnread?: IMessage; unreadNotLoaded?: number }>({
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
	'groups.history',
	{
		summary: 'Get Group History',
		tags: ['Groups'],
		description: `Retrieves the messages from a private channel you belong to.

### Changelog
| Version | Description             |
| ------- | ----------------------- |
| 0.75.0  | Added \`offset\` property |
| 0.48.0  | Added                   |`,
		examples: {
			query: {
				roomId: 'jdiue8TGkodp',
				latest: '2025-09-30T13:42:25.304Z',
				oldest: '2025-05-30T13:42:25.304Z',
				inclusive: true,
				unreads: false,
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							messages: [
								{
									_id: 'AkzpHAvZpdnuchw2a',
									rid: 'ByehQjC44FwMeiLbX',
									msg: 'hi',
									ts: '2025-12-09T12:50:51.555Z',
									u: {
										_id: 'y65tAmHs93aDChMWu',
										username: 'testing',
									},
									_updatedAt: '2025-12-09T12:50:51.562Z',
								},
								{
									_id: 'vkLMxcctR4MuTxreF',
									t: 'uj',
									rid: 'ByehQjC44FwMeiLbX',
									ts: '2025-12-08T15:41:37.730Z',
									msg: 'testing2',
									u: {
										_id: 'bRtgdhzM6PD9F8pSx',
										username: 'testing2',
									},
									groupable: false,
									_updatedAt: '2025-12-08T16:03:25.235Z',
								},
								{
									_id: 'bfRW658nEyEBg75rc',
									t: 'uj',
									rid: 'ByehQjC44FwMeiLbX',
									ts: '2025-12-07T15:47:49.099Z',
									msg: 'testing',
									u: {
										_id: 'nSYqWzZ4GsKTX4dyK',
										username: 'testing1',
									},
									groupable: false,
									_updatedAt: '2025-12-07T15:47:49.099Z',
								},
								{
									_id: 'pbuFiGadhRZTKouhB',
									t: 'uj',
									rid: 'ByehQjC44FwMeiLbX',
									ts: '2025-12-06T17:57:38.635Z',
									msg: 'testing',
									u: {
										_id: 'y65tAmHs93aDChMWu',
										username: 'testing',
									},
									groupable: false,
									_updatedAt: '2025-12-06T17:57:38.635Z',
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
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomName: 'Name of the private group; an alternative to `roomId`.',
			showThreadMessages: 'Set to `false` to leave out messages that belong to threads; defaults to including them.',
			sort: 'Accepted for compatibility; not used by this endpoint.',
			roomId: 'The room id.',
			latest: 'The end of the time range of messages to retrieve. The default value is the current date and time.',
			oldest: 'The start of the time range to retrieve messages.',
			inclusive: 'Whether messages sent on the latest and oldest dates should be included. The default value is false.',
			unreads: 'Whether unread messages should be included in the response. The default value is false.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isGroupsHistoryProps,
		response: {
			200: groupsHistoryResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.queryParams,
			userId: this.userId,
			checkedArchived: false,
		});

		let latestDate = new Date();
		if (this.queryParams.latest) {
			latestDate = new Date(this.queryParams.latest);
		}

		let oldestDate = undefined;
		if (this.queryParams.oldest) {
			oldestDate = new Date(this.queryParams.oldest);
		}

		const inclusive = this.queryParams.inclusive === 'true';

		let count = 20;
		if (this.queryParams.count) {
			count = parseInt(String(this.queryParams.count));
		}

		let offset = 0;
		if (this.queryParams.offset) {
			offset = parseInt(String(this.queryParams.offset));
		}

		const unreads = this.queryParams.unreads === 'true';

		const showThreadMessages = this.queryParams.showThreadMessages !== 'false';

		const result = await getChannelHistory({
			rid: findResult.rid,
			fromUserId: this.userId,
			latest: latestDate,
			oldest: oldestDate,
			inclusive,
			offset,
			count,
			unreads,
			showThreadMessages,
		});

		if (!result || typeof result !== 'object' || Array.isArray(result)) {
			return API.v1.forbidden();
		}

		return API.v1.success(result);
	},
);

API.v1.get(
	'groups.info',
	{
		summary: 'Get Group Information',
		tags: ['Groups'],
		description: `Retrieves the information about a private channel you belong to.

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
			},
			response: {
				200: {
					Success: {
						value: {
							group: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'testing',
								fname: 'testing',
								t: 'p',
								msgs: 0,
								usersCount: 2,
								u: {
									_id: 'HKKPmF8rZh45GMHWH',
									username: 'marc.anp',
								},
								customFields: {},
								broadcast: false,
								encrypted: false,
								ts: '2020-05-21T13:16:24.749Z',
								ro: false,
								default: false,
								sysMes: true,
								_updatedAt: '2020-05-21T13:16:24.772Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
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
		query: isGroupsInfoProps,
		response: {
			200: groupResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.queryParams,
			userId: this.userId,
			checkedArchived: false,
		});

		const room = await Rooms.findOneById(findResult.rid, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		return API.v1.success({
			group: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

API.v1.post(
	'groups.invite',
	{
		summary: 'Invite Users to Group',
		tags: ['Groups'],
		description: `Invite one user or bulk users to a private channel. Any of the following permissions are required:
* \`add-user-to-joined-room\`: This permission is required if you want to add users to the channel that you have joined.
* \`add-user-to-any-p-room\`: This permission is required to add users to any private channel.

You can identify the group by \`roomId\` or \`roomName\`, and the user(s) by \`userId\`, \`username\`, \`userIds\`, or \`usernames\`.

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 0.48.0  | Added       |`,
		examples: {
			body: {
				'Invite by IDs': {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'nSYqWzZ4GsKTX4dyK',
					},
				},
				'Invite by names': {
					value: {
						roomName: 'private-abc',
						username: 'john.doe',
					},
				},
				'Invite multiple users by ID': {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userIds: ['nSYqWzZ4GsKTX4dyK', 'SYqWzZ4Gsasdfgh'],
					},
				},
				'Invite multiple users by username': {
					value: {
						roomName: 'private-abc',
						usernames: ['john.doe', 'jane.doe'],
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							group: {
								_id: 'ByehQjC44FwMeiLbX',
								ts: '2016-11-30T21:23:04.737Z',
								t: 'p',
								name: 'testing',
								usernames: ['testing', 'testing1'],
								u: {
									_id: 'aobEdbYhXfu5hkeqG',
									username: 'testing1',
								},
								msgs: 1,
								_updatedAt: '2016-12-09T12:50:51.575Z',
								lm: '2016-12-09T12:50:51.555Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Room parameter required': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
					'User parameter required': {
						value: {
							success: false,
							error: 'Please provide "userId" or "username" or "userIds" or "usernames" as param [error-users-params-not-provided]',
							errorType: 'error-users-params-not-provided',
						},
					},
				},
				403: {
					'Permission required': {
						value: {
							success: false,
							error: 'Not allowed [error-not-allowed]',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isGroupsInviteProps,
		response: {
			200: groupResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const roomId = 'roomId' in this.bodyParams ? this.bodyParams.roomId : '';
		const roomName = 'roomName' in this.bodyParams ? this.bodyParams.roomName : '';
		const idOrName = roomId || roomName;

		if (!idOrName?.trim()) {
			throw new ClientSafeError('error-room-param-not-provided', 'The parameter "roomId" or "roomName" is required');
		}

		const groupRoom = await Rooms.findOneByIdOrName(idOrName);
		const { _id: rid, t: type } = groupRoom || {};

		if (!rid || type !== 'p') {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		if (groupRoom && invitesByRawUsername(groupRoom)) {
			const usernames = await getUsernameListFromParams(this.bodyParams);

			await addUsersToRoomMethod(this.userId, { rid, users: usernames }, this.user);
		} else {
			const users = await getUserListFromParams(this.bodyParams);

			if (!users.length) {
				throw new ClientSafeError('error-empty-invite-list', 'Cannot invite if no valid users are provided');
			}

			await addUsersToRoomMethod(this.userId, { rid, users: users.map((u) => u.username).filter(isTruthy) }, this.user);
		}

		const room = await Rooms.findOneById(rid, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		return API.v1.success({
			group: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

API.v1.post(
	'groups.kick',
	{
		summary: 'Remove User from Group',
		tags: ['Groups'],
		description: `Remove a user from the private group/channel. Permission required: \`kick-user-from-any-p-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 0.48.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'nSYqWzZ4GsKTX4dyK',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							group: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'invite-me',
								t: 'p',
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
				403: {
					'No permission': {
						value: {
							success: false,
							error: 'Not allowed [error-not-allowed]',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomUserBody<{ roomId?: string; roomName?: string; userId?: string; username?: string; user?: string }>(),
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const room = await getRoomFromParams(this.bodyParams);

		const user = await getUserFromParams(this.bodyParams);
		if (!user?.username) {
			return API.v1.failure('Invalid user');
		}

		await removeUserFromRoomMethod(this.userId, { rid: room._id, username: user.username });

		return API.v1.success();
	},
);

API.v1.post(
	'groups.leave',
	{
		summary: 'Leave Group',
		tags: ['Groups'],
		description: `Leave a private channel. Leave a private channel. If a group owner is leaving, they must set another owner before leaving the group. Permission required: \`leave-p\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
		examples: {
			response: {
				200: {
					Success: {
						value: {
							group: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'invite-me',
								t: 'p',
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
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'You are the last owner. Please set new owner before leaving the room. [error-you-are-last-owner]',
							errorType: 'error-you-are-last-owner',
							details: {
								method: 'leaveRoom',
							},
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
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
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		const user = await Users.findOneById(this.userId);
		if (!user) {
			return API.v1.failure('Invalid user');
		}
		await leaveRoomMethod(user, findResult.rid);

		return API.v1.success();
	},
);

// List Private Groups a user has access to
const groupsListResponseSchema = ajv.compile<{ groups: IRoom[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		groups: { type: 'array', items: { $ref: '#/components/schemas/IRoom' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['groups', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'groups.list',
	{
		summary: 'Get Groups',
		tags: ['Groups'],
		description: `Lists all the private channels you are a member of.

### Changelog
| Version | Description                                  |
| ------- | -------------------------------------------- |
| 0.67.0  | Removed \`query\` parameter support.           |
| 0.62.0  | Add \`query\` parameter support.               |
| 0.49.0  | Count and offset query parameters supported. |
| 0.33.0  | Added                                        |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							groups: [
								{
									_id: 'ByehQjC44FwMeiLbX',
									name: 'test-test',
									t: 'p',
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
								{
									_id: 't7qapfhZjANMRAi5w',
									name: 'testing',
									t: 'p',
									msgs: 0,
									u: {
										_id: 'y65tAmHs93aDChMWu',
										username: 'testing2',
									},
									ts: '2016-12-01T15:08:58.042Z',
									ro: false,
									sysMes: true,
									_updatedAt: '2016-12-09T15:22:40.656Z',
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
			query: 'Accepted for compatibility; not used by this endpoint.',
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
		query: isGroupsListProps,
		response: {
			200: groupsListResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const subs = await Subscriptions.findByUserIdAndTypes(this.userId, ['p'], { projection: { rid: 1 } }).toArray();
		const rids = subs.map(({ rid }) => rid).filter(Boolean);

		if (rids.length === 0) {
			return API.v1.success({
				groups: [],
				offset,
				count: 0,
				total: 0,
			});
		}

		const { cursor, totalCount } = Rooms.findPaginatedByTypeAndIds('p', rids, {
			sort: sort || { name: 1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [groups, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			groups: await Promise.all(groups.map((room) => composeRoomWithLastMessage(room, this.userId))),
			offset,
			count: groups.length,
			total,
		});
	},
);

API.v1.get(
	'groups.listAll',
	{
		summary: 'Get List of User Groups',
		tags: ['Groups'],
		description: `Lists all the private groups/channels of the workspace.

Permission required: \`view-room-administration\`

### Changelog
| Version | Description                    |
| ------- | ------------------------------ |
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 0.62.0  | Add 'query' parameter support. |
| 0.59.0  | Added                          |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							groups: [
								{
									_id: 'xA52DRDM7dqx2PfTp',
									name: 'private1',
									fname: 'private1',
									t: 'p',
									msgs: 0,
									u: {
										_id: '3WpJQkDHhrWPBvXuW',
										username: 'admin',
									},
									customFields: {
										companyId: 'org1',
									},
									ts: '2018-01-21T21:05:06.729Z',
									ro: false,
									sysMes: true,
									_updatedAt: '2018-01-21T21:05:06.729Z',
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
			query: 'Accepted for compatibility; not used by this endpoint.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isGroupsListProps,
		permissionsRequired: ['view-room-administration'],
		response: {
			200: groupsListResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();
		const ourQuery = { t: 'p' as RoomType };

		const { cursor, totalCount } = Rooms.findPaginated(ourQuery, {
			sort: sort || { name: 1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [rooms, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			groups: await Promise.all(rooms.map((room) => composeRoomWithLastMessage(room, this.userId))),
			offset,
			count: rooms.length,
			total,
		});
	},
);

// Loose query validator (mirrors channels.members): coerces single status value to array and accepts filter/sort/pagination.
const groupsMembersQuery = ajvQuery.compile<{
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
const groupsMembersResponseSchema = ajv.compile<{ members: IUser[]; count: number; offset: number; total: number }>({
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
	'groups.members',
	{
		summary: 'List Group Members',
		tags: ['Groups'],
		description: `Lists the members of a private group. 

Permission required if the room is broadcast.: \`view-broadcast-member-list\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.59.0  | Added       |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
				count: 50,
				offset: 50,
				status: '["online", "away"]',
			},
			response: {
				200: {
					Success: {
						value: {
							members: [
								{
									_id: 'Q4GkX6RMepGDdQ7YJ',
									status: 'online',
									name: 'Marc Pow',
									utcOffset: -3,
									username: 'marc.pow',
								},
								{
									_id: 'rocket.cat',
									name: 'Rocket.Cat',
									username: 'rocket.cat',
									status: 'online',
									utcOffset: 0,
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
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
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
			status: "The user's status (search filter).",
			filter: 'Extra search filters to be applied to the fields defined in the `Accounts_SearchFields` setting.',
		},
		authRequired: true,
		query: groupsMembersQuery,
		response: {
			200: groupsMembersResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.queryParams,
			userId: this.userId,
		});

		if (findResult.broadcast && !(await hasPermissionAsync(this.user, 'view-broadcast-member-list', findResult.rid))) {
			return API.v1.forbidden();
		}

		const { offset: skip, count: limit } = await getPaginationItems(this.queryParams);
		const { sort = {} } = await this.parseJsonQuery();

		const { status, filter } = this.queryParams;

		const hidden = await getUsersHiddenFrom(this.userId);

		const { cursor, totalCount } = await findUsersOfRoom({
			rid: findResult.rid,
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

// Flat query shape so roomId/roomName both destructure and pinned stays a string; oneOf rejects passing both room params (400).
const groupsMessagesQuery = ajvQuery.compile<{
	roomId?: string;
	roomName?: string;
	mentionIds?: string;
	starredIds?: string;
	pinned?: string;
	offset?: number;
	count?: number;
	sort?: string;
}>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		roomName: { type: 'string' },
		mentionIds: { type: 'string' },
		starredIds: { type: 'string' },
		pinned: { type: 'string' },
		...paginationQueryProperties,
		sort: { type: 'string' },
	},
	oneOf: [{ required: ['roomId'] }, { required: ['roomName'] }],
	additionalProperties: false,
});

const groupsMessagesResponseSchema = ajv.compile<{ messages: IMessage[]; count: number; offset: number; total: number }>({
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
	'groups.messages',
	{
		summary: 'Get Group Messages',
		tags: ['Groups'],
		description: `Lists all the messages in a private channel. 

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`query\` parameter.       |
| 7.0.0  | Added \`mentionIds\`, \`starredIds\`, \`pinned\` query parameters.|
| 0.59.0  | Added       |`,
		examples: {
			query: {
				roomId: 'dlpfuijw7ej',
				roomName: 'general',
				offset: 50,
				count: 50,
				mentionIds: 'dud0wu900',
				starredIds: 'dud0wu900',
				pinned: 'true',
			},
			response: {
				200: {
					Success: {
						value: {
							messages: [
								{
									_id: 'CeXwh5eBbdrtvnqG6',
									rid: 'agh2Sucgb54RQ8dDo',
									msg: 's',
									ts: '2018-10-05T13:48:21.616Z',
									u: {
										_id: 'KPkEYwKKBKZnEEPpt',
										username: 'marc.pow',
										name: 'Marc Pow',
									},
									_updatedAt: '2018-10-05T13:48:49.535Z',
									reactions: {
										':frowning2:': {
											usernames: ['marcos.defendi'],
										},
									},
									mentions: [],
									channels: [],
									starred: {
										_id: 'KPkEYwKKBKZnEEPpt',
									},
								},
								{
									_id: 'MrAeupRiF9TvhMesK',
									t: 'room_changed_privacy',
									rid: 'agh2Sucgb54RQ8dDo',
									ts: '2018-10-05T00:11:16.998Z',
									msg: 'Private Group',
									u: {
										_id: 'rocketchat.internal.admin.test',
										username: 'rocketchat.internal.admin.test',
									},
									groupable: false,
									_updatedAt: '2018-10-05T00:11:16.998Z',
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
			roomId: 'The room ID. It is required if the `roomName` is not provided.',
			roomName: 'The room name.  It is required if the `roomId` is not provided.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			mentionIds:
				'Filter the messages where a user has been mentioned by the userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
			starredIds: 'Filter the messages a user have starred by userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
			pinned: 'Filter pinned messages.',
		},
		authRequired: true,
		query: groupsMessagesQuery,
		response: {
			200: groupsMessagesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { roomId, roomName, mentionIds, starredIds, pinned } = this.queryParams;

		const findResult = await findPrivateGroupByIdOrName({
			params: {
				...(roomId && { roomId }),
				...(roomName && { roomName }),
			},
			userId: this.userId,
		});
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const parseIds = (ids: string | undefined, field: string) =>
			typeof ids === 'string' && ids ? { [field]: { $in: ids.split(',').map((id) => id.trim()) } } : {};

		const ourQuery = {
			rid: findResult.rid,
			...parseIds(mentionIds, 'mentions._id'),
			...parseIds(starredIds, 'starred._id'),
			...(pinned?.toLowerCase() === 'true' ? { pinned: true } : {}),
			_hidden: { $ne: true },
		};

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

const groupsOnlineResponseSchema = ajv.compile<{ online: Pick<IUser, '_id' | 'username'>[] }>({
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

// TODO: CACHE: same as channels.online
API.v1.get(
	'groups.online',
	{
		summary: 'Get Group Online Users',
		tags: ['Groups'],
		description: `Lists all online users of a particular group (private channel). You will not be able to view the users if you are not a member of this private channel, unless you have admin permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Made the \`_id\` parameter required. Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when refused.       |
| 0.52.0  | Added       |
|7.0.0   | Replaced \`query\` parameter with \`_id\` parameter       |`,
		examples: {
			query: {
				_id: '5HmCfpoB7jp2uibTC',
			},
			response: {
				200: {
					Success: {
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
				400: {
					'Invalid or missing query parameter': {
						value: {
							success: false,
							error: 'Invalid query',
						},
					},
				},
				403: {
					'Error if you are not a member of the private channel': {
						value: {
							success: false,
							error: 'Not Allowed [error-not-allowed]',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			_id: `Enter the group's ID. You can find list of groups IDs using any of the following endpoints:
* <a href='https://docs.rocket.chat/apidocs/get-list-of-user-groups' target='_blank'>Get List of User Groups</a>: This endpoint returns all private channels in the workspace, if you have the required permissions to view them.
* <a href='https://docs.rocket.chat/apidocs/get-groups' target='_blank'>Get Groups</a>: This endpoint returns the private channels that you are a member of.`,
		},
		authRequired: true,
		query: isGroupsOnlineProps,
		response: {
			200: groupsOnlineResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { _id } = this.queryParams;

		const room = await Rooms.findOneByIdAndType(_id, 'p');
		if (!room) {
			return API.v1.failure('Group does not exists');
		}

		if (!(await canAccessRoomAsync(room, this.user))) {
			throw new ClientSafeError('error-not-allowed', 'Not Allowed');
		}

		const hidden = await getUsersHiddenFrom(this.userId);

		const online: Pick<IUser, '_id' | 'username'>[] = filterHiddenUsers(
			await Users.findUsersNotOffline({
				projection: {
					username: 1,
				},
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
			online: onlineInRoom.filter(Boolean) as IUser[],
		});
	},
);

API.v1.post(
	'groups.open',
	{
		summary: 'Add Group to List',
		tags: ['Groups'],
		description: `Use this endpoint to add the private group/channel back to the list of rooms in the workspace sidebar, if you have used the <a href='https://docs.rocket.chat/apidocs/close-group' target='_blank'>groups.close</a> endpoint to remove the channel from the sidebar.

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
		examples: {
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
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
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
			checkedArchived: false,
		});

		if (findResult.open) {
			return API.v1.failure(`The private group, ${findResult.name}, is already open for the sender`);
		}

		await openRoom(this.userId, findResult.rid);

		return API.v1.success();
	},
);

API.v1.post(
	'groups.removeModerator',
	{
		summary: 'Remove Group Moderator',
		tags: ['Groups'],
		description: `Remove the \`moderator\` role from a user in a private channel. 

Permission required: \`set-moderator\`

### Changelog

| Version | Description |
| ------- | ----------- |
| 0.49.4  | Added       |`,
		examples: {
			body: {
				Success: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'oCHkav5Zf6vmpu2W2',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The required "userId" or "username" param was not provided [error-user-param-not-provided]',
							errorType: 'error-user-param-not-provided',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomUserBody<{ roomId?: string; roomName?: string; userId?: string; username?: string; user?: string }>(),
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		const user = await getUserFromParams(this.bodyParams);

		await removeRoomModerator(this.userId, findResult.rid, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'groups.removeOwner',
	{
		summary: 'Remove Group Owner',
		tags: ['Groups'],
		description: `Remove the \`owner\` role from a user in a private channel. 

Permission required: \`set-owner\` 

### Changelog

| Version | Description |
| ------- | ----------- |
| 0.49.4  | Added       |`,
		examples: {
			body: {
				Success: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						userId: 'oCHkav5Zf6vmpu2W2',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The required "userId" or "username" param was not provided [error-user-param-not-provided]',
							errorType: 'error-user-param-not-provided',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomUserBody<{ roomId?: string; roomName?: string; userId?: string; username?: string; user?: string }>(),
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		const user = await getUserFromParams(this.bodyParams);

		await removeRoomOwner(this.userId, findResult.rid, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'groups.removeLeader',
	{
		summary: 'Remove Group Leader',
		tags: ['Groups'],
		description: `Remove the \`leader\` role from a user in a private channel. 

Permission required: \`set-leader\`


### Changelog

| Version | Description |
| ------- | ----------- |
| 0.58.0  | Added       |`,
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
		body: roomUserBody<{ roomId?: string; roomName?: string; userId?: string; username?: string; user?: string }>(),
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		const user = await getUserFromParams(this.bodyParams);

		await removeRoomLeader(this.userId, findResult.rid, user._id);

		return API.v1.success();
	},
);

API.v1.post(
	'groups.rename',
	{
		summary: 'Rename Group',
		tags: ['Groups'],
		description: `Rename a private channel. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						name: 'new-name',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							group: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'new-name',
								t: 'p',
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
					'Example 1': {
						value: {
							success: false,
							error: 'The bodyParam "name" is required',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; name: string }>({ name: { type: 'string' } }, ['name']),
		response: {
			200: groupResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!this.bodyParams.name?.trim()) {
			return API.v1.failure('The bodyParam "name" is required');
		}

		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		await saveRoomSettings(this.userId, findResult.rid, 'roomName', this.bodyParams.name);

		const room = await Rooms.findOneById(findResult.rid, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		return API.v1.success({
			group: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

API.v1.post(
	'groups.setCustomFields',
	{
		summary: 'Set Group Custom Fields',
		tags: ['Groups'],
		description: `Set custom fields for the private channel. These custom fields are not displayed on the workspace UI.
Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.62.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'euzoT67Gx6nXcn66M',
						customFields: {
							company: 'sell-and-more',
						},
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							group: {
								_id: '66c88dae237405fc05fc1f06',
								fname: 'api-team2',
								_updatedAt: '2025-11-20T08:26:12.813Z',
								name: 'api-team2',
								t: 'p',
								msgs: 17,
								usersCount: 2,
								u: {
									_id: 'C38WSSzrGd2NCjzqJ',
									username: 'test.cat',
									name: 'test.cat',
								},
								ts: '2024-08-23T13:25:02.959Z',
								ro: false,
								sidepanel: {
									items: ['discussions'],
								},
								teamId: '66c88daf237405fc05fc1f08',
								teamMain: true,
								rolePrioritiesCreated: 2,
								lastMessage: {
									_id: '3yXev48EfPnBwfvDN',
									rid: '66c88dae237405fc05fc1f06',
									msg: 'hello world',
									ts: '2025-10-28T06:32:52.861Z',
									u: {
										_id: 'C38WSSzrGd2NCjzqJ',
										username: 'test.cat',
										name: 'Test Cat',
									},
									_updatedAt: '2025-10-28T06:32:52.983Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'hello world',
												},
											],
										},
									],
								},
								lm: '2025-10-28T06:32:52.861Z',
								encrypted: false,
								e2eKeyId: '8ee4c64e1012',
								retention: {
									enabled: false,
									overrideGlobal: false,
								},
								announcement: 'testing announcement',
								announcementDetails: null,
								customFields: {
									company: 'sell-and-more',
								},
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The bodyParam "customFields" is required with a type like object.',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; customFields: Record<string, unknown> }>(
			{ customFields: { type: 'object' } },
			['customFields'],
		),
		response: {
			200: groupResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		await saveRoomSettings(this.userId, findResult.rid, 'roomCustomFields', this.bodyParams.customFields);

		const room = await Rooms.findOneById(findResult.rid, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		return API.v1.success({
			group: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

API.v1.post(
	'groups.setDescription',
	{
		summary: 'Set Group Description',
		tags: ['Groups'],
		description: `Set the description for the private channel. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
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
							description: 'Testing out everything.',
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The bodyParam "description" is required',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; description: string }>({ description: { type: 'string' } }, ['description']),
		response: {
			200: descriptionResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		await saveRoomSettings(this.userId, findResult.rid, 'roomDescription', this.bodyParams.description || '');

		return API.v1.success({
			description: this.bodyParams.description || '',
		});
	},
);

API.v1.post(
	'groups.setPurpose',
	{
		summary: 'Set Group Purpose',
		tags: ['Groups'],
		description: `(Obsolete) Sets the description for the group/channel (the same as \`groups.setDescription\`).

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						purpose: 'Test out everything',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							purpose: 'Testing out everything.',
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; purpose: string }>({ purpose: { type: 'string' } }, ['purpose']),
		response: {
			200: purposeResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		await saveRoomSettings(this.userId, findResult.rid, 'roomDescription', this.bodyParams.purpose || '');

		return API.v1.success({
			purpose: this.bodyParams.purpose || '',
		});
	},
);

API.v1.post(
	'groups.setReadOnly',
	{
		summary: 'Set Group as Read Only',
		tags: ['Groups'],
		description: `Set or unset a private channel as <a href='https://docs.rocket.chat/docs/channels#readonly-channels' target='_blank'>read-only</a>. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.49.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMei5LbX',
						readOnly: true,
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							group: {
								_id: 'ByehQjC44FwMei5LbX',
								name: 'testing-private',
								t: 'p',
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
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The bodyParam "readOnly" is required',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; readOnly: boolean }>({ readOnly: { type: 'boolean' } }, ['readOnly']),
		response: {
			200: groupResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		if (findResult.ro === this.bodyParams.readOnly) {
			return API.v1.failure('The private group read only setting is the same as what it would be changed to.');
		}

		await saveRoomSettings(this.userId, findResult.rid, 'readOnly', this.bodyParams.readOnly);

		const room = await Rooms.findOneById(findResult.rid, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		return API.v1.success({
			group: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

API.v1.post(
	'groups.setTopic',
	{
		summary: 'Set Group Topic',
		tags: ['Groups'],
		description: `Sets the topic for the private channel. The topic is displayed next to the room name in the header. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						topic: 'Discuss all of the testing',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							topic: 'Testing out everything.',
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The bodyParam "topic" is required',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; topic: string }>({ topic: { type: 'string' } }, ['topic']),
		response: {
			200: topicResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		await saveRoomSettings(this.userId, findResult.rid, 'roomTopic', this.bodyParams.topic || '');

		return API.v1.success({
			topic: this.bodyParams.topic || '',
		});
	},
);

API.v1.post(
	'groups.setType',
	{
		summary: 'Set Group Type',
		tags: ['Groups'],
		description: `Set the room type. The group type can be either \`c\` (public) or \`p\` (private). Any of the following permissions are required:
* \`create-c\`: This permission is required if you are changing a private channel to a public channel.
* \`create-p\`: This permission is required if you are changing a public channel to a private room.
* \`create-team-channel\`: This permission is required if you are changing a team's private channel to a public channel.
* \`create-team-group\`: This permission is required if you are changing a team's public channel to a private room.

For ABAC-managed private rooms, changing the type from \`p\` to \`c\` is rejected with \`error-action-not-allowed\`.
When the type changes to \`c\` (public) and the group has ABAC attributes, all ABAC attributes on the group are cleared as part of the conversion.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.5.0   | Added ABAC behavior for \`p\` -> \`c\`: ABAC-managed private rooms are rejected, and successful conversions to public clear group ABAC attributes. |
| 0.49.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						type: 'c',
					},
				},
			},
			response: {
				200: {
					Example: {
						value: {
							group: {
								_id: 'ByehQjC44FwMeiLbX',
								name: 'testing0',
								t: 'c',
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
					'Missing body param: type': {
						value: {
							success: false,
							error: 'The bodyParam "type" is required',
						},
					},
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
		body: roomTargetBody<{ roomId?: string; roomName?: string; type: string }>({ type: { type: 'string' } }, ['type']),
		response: {
			200: groupResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!this.bodyParams.type?.trim()) {
			return API.v1.failure('The bodyParam "type" is required');
		}

		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		if (findResult.t === this.bodyParams.type) {
			return API.v1.failure('The private group type is the same as what it would be changed to.');
		}

		await saveRoomSettings(this.userId, findResult.rid, 'roomType', this.bodyParams.type as RoomType);

		const room = await Rooms.findOneById(findResult.rid, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		return API.v1.success({
			group: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

API.v1.post(
	'groups.setAnnouncement',
	{
		summary: 'Set Group Announcement',
		tags: ['Groups'],
		description: `Set the private channel announcement. Announcements are displayed at the top of the rooms, under the header.
Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.70.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'ByehQjC44FwMeiLbX',
						announcement: 'Test announcement',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							announcement: 'Test out everything.',
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; announcement: string }>({ announcement: { type: 'string' } }, [
			'announcement',
		]),
		response: {
			200: announcementResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		await saveRoomSettings(this.userId, findResult.rid, 'roomAnnouncement', this.bodyParams.announcement || '');

		return API.v1.success({
			announcement: this.bodyParams.announcement || '',
		});
	},
);

API.v1.post(
	'groups.unarchive',
	{
		summary: 'Unarchive Group',
		tags: ['Groups'],
		description: `Unarchive a private channel. Permission required: \`unarchive-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.48.0  | Added       |`,
		examples: {
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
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
		const findResult = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
			checkedArchived: false,
		});

		await executeUnarchiveRoom(this.userId, findResult.rid);

		return API.v1.success();
	},
);

const groupsRolesResponseSchema = ajv.compile<{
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
	'groups.roles',
	{
		summary: 'List Group Roles',
		tags: ['Groups'],
		description: `List all the roles of users in the private channel.

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.65.0  | Added       |`,
		examples: {
			query: {
				roomId: '67ade8ef57422a89b02e2ce3',
			},
			response: {
				200: {
					Example: {
						value: {
							roles: [
								{
									rid: 'BaE62jfDLXK3Xo6BA',
									u: {
										_id: 'BkNkw3iKgNyhMbPyW',
										username: 'ronnie.dio',
										name: 'Ronnie James Dio',
									},
									roles: ['moderator'],
									_id: 'ehPuGyZBedznJsQHp',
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
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			roomName: 'Name of the private group; an alternative to `roomId`.',
			roomId: "Enter the private channel ID. Alternatively, you can use the `roomName` parameter and enter the private channel's name.",
		},
		authRequired: true,
		query: isGroupsRolesProps,
		response: {
			200: groupsRolesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.queryParams,
			userId: this.userId,
		});

		const roles = await executeGetRoomRoles(findResult.rid, this.user);

		return API.v1.success({
			roles,
		});
	},
);

const groupsModeratorsResponseSchema = ajv.compile<{ moderators: { _id: string; username?: string; name?: string }[] }>({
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
	'groups.moderators',
	{
		summary: 'Get Group Moderators',
		tags: ['Groups'],
		description: `Lists the moderators of a private channel.

### Changelog
| Version | Description |
| ------- | ----------- |
| 0.70.0  | Added       |`,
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
									_id: 'hifeRG56fjlsp',
									username: 'marc.cat',
									name: 'Marc Cat',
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
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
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
		query: isGroupsModeratorsProps,
		response: {
			200: groupsModeratorsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const findResult = await findPrivateGroupByIdOrName({
			params: this.queryParams,
			userId: this.userId,
		});

		const moderators = await Subscriptions.findByRoomIdAndRoles(findResult.rid, ['moderator'], {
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
	'groups.setEncrypted',
	{
		summary: 'Set Group as Encrypted',
		tags: ['Groups'],
		description: `Set a private channel as encrypted. Learn about <a href='https://docs.rocket.chat/v1/docs/end-to-end-encryption-user-guide' target='_blank'>end-to-end encryption here</a>. Permission required: \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 3.13.0  | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						encrypted: false,
						roomId: 'JZ8Y2dLfYhsg323Rf',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							group: {
								_id: 'JZ8Y2dLfYhsg323Rf',
								fname: 'test',
								description: '',
								broadcast: false,
								encrypted: false,
								teamMain: true,
								name: 'test',
								t: 'p',
								msgs: 0,
								usersCount: 1,
								u: {
									_id: 'd26x6zSkaPSe5gCyy',
									username: 'rodriq',
								},
								ts: '2021-10-22T11:59:17.029Z',
								ro: false,
								teamId: '6172a795c563fc000acc4629',
								_updatedAt: '2021-10-22T12:00:11.496Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Invalid  RoomId or RoomName': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any group [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
					'No RoomId or Roomname': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required [error-room-param-not-provided]',
							errorType: 'error-room-param-not-provided',
						},
					},
				},
			},
		},
		authRequired: true,
		body: roomTargetBody<{ roomId?: string; roomName?: string; encrypted: boolean }>({ encrypted: { type: 'boolean' } }, ['encrypted']),
		response: {
			200: groupResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { encrypted, ...params } = this.bodyParams;

		const findResult = await findPrivateGroupByIdOrName({
			params,
			userId: this.userId,
		});

		await saveRoomSettings(this.userId, findResult.rid, 'encrypted', encrypted);

		const room = await Rooms.findOneById(findResult.rid, { projection: API.v1.defaultFieldsToExclude });

		if (!room) {
			throw new ClientSafeError('error-room-not-found', 'The required "roomId" or "roomName" param provided does not match any group');
		}

		return API.v1.success({
			group: await composeRoomWithLastMessage(room, this.userId),
		});
	},
);

const groupsConvertToTeamResponseSchema = ajv.compile<{ team: ITeam }>({
	type: 'object',
	properties: {
		team: { $ref: '#/components/schemas/ITeam' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['team', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'groups.convertToTeam',
	{
		summary: 'Convert a Group to Team',
		tags: ['Groups'],
		description: `Convert a private channel to a team. Permissions required: \`create-team\`, \`edit-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 3.13.0  | Added       |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						roomId: 'JZ8Y2dLfYhsg323Rf',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							team: {
								_id: '6172b15bc563fc000acc462e',
								name: 'ddd',
								type: 1,
								createdAt: '2021-10-22T12:40:59.928Z',
								createdBy: {
									_id: 'd26x6zSkaPSe5gCyy',
									username: 'rod',
								},
								_updatedAt: '2021-10-22T12:40:59.928Z',
								roomId: 'h3HLZkQdrWCPg2RN7',
							},
							success: true,
						},
					},
				},
				400: {
					'Team name exists': {
						value: {
							success: false,
							error: 'team-name-already-exists',
						},
					},
					'Room name is required': {
						value: {
							success: false,
							error: 'The parameter "roomId" or "roomName" is required',
						},
					},
					'Room not found': {
						value: {
							success: false,
							error: 'The required "roomId" or "roomName" param provided does not match any group [error-room-not-found]',
							errorType: 'error-room-not-found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isGroupsConvertToTeamProps,
		response: {
			200: groupsConvertToTeamResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (('roomId' in this.bodyParams && !this.bodyParams.roomId) || ('roomName' in this.bodyParams && !this.bodyParams.roomName)) {
			return API.v1.failure('The parameter "roomId" or "roomName" is required');
		}

		const room = await findPrivateGroupByIdOrName({
			params: this.bodyParams,
			userId: this.userId,
		});

		if (!room) {
			return API.v1.failure('Private group not found');
		}

		if (!(await hasAllPermissionAsync(this.user, ['create-team', 'edit-room'], room.rid))) {
			return API.v1.forbidden();
		}

		const subscriptions = await Subscriptions.findByRoomId(room.rid, {
			projection: { 'u._id': 1 },
		}).toArray();

		const members = subscriptions.map((s) => s.u?._id);

		const teamData = {
			team: {
				name: room.name,
				type: 1,
			},
			members,
			room: {
				name: room.name,
				id: room.rid,
			},
		};

		const team = await Team.create(this.userId, teamData);

		return API.v1.success({ team });
	},
);
