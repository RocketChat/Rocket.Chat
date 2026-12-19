/**
 * Docs: https://github.com/RocketChat/developer-docs/blob/master/reference/api/rest-api/endpoints/team-collaboration-endpoints/im-endpoints
 */
import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IRoom, ISubscription, IUploadWithUser, IUser, UserStatus } from '@rocket.chat/core-typings';
import { Subscriptions, Uploads, Messages, Rooms, Users } from '@rocket.chat/models';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	isDmBlockUserProps,
	isDmCreateProps,
	isDmFileProps,
	isDmHistoryProps,
	isDmLeaveProps,
	isDmMemberProps,
	isDmMessagesProps,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { FindOptions } from 'mongodb';

import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { eraseRoom } from '../../lib/eraseRoom';
import { openRoom } from '../../lib/openRoom';
import { getRoomByNameOrIdWithOptionToJoin } from '../../lib/rooms/getRoomByNameOrIdWithOptionToJoin';
import { effectiveStatusFilter } from '../../lib/statusVisibility/effectiveStatus';
import { getUsersHiddenFrom, redactHiddenUser } from '../../lib/statusVisibility/hiddenUsers';
import { blockUserMethod } from '../../lib/users/blockUser';
import { unblockUserMethod } from '../../lib/users/unblockUser';
import { normalizeMessagesForUser } from '../../lib/utils/lib/normalizeMessagesForUser';
import { createDirectMessage } from '../../meteor-methods/messages/createDirectMessage';
import { getChannelHistory } from '../../meteor-methods/messages/getChannelHistory';
import { hideRoomMethod } from '../../meteor-methods/rooms/hideRoom';
import { leaveRoomMethod } from '../../meteor-methods/rooms/leaveRoom';
import { saveRoomSettings } from '../../meteor-methods/rooms/saveRoomSettings';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import type { TypedAction } from '../definition';
import { addUserToFileObj } from '../lib/addUserToFileObj';
import { composeRoomWithLastMessage } from '../lib/composeRoomWithLastMessage';
import { getPaginationItems } from '../lib/getPaginationItems';

const findDirectMessageRoom = async (
	keys: { roomId?: string; username?: string },
	uid: string,
): Promise<{ room: IRoom; subscription: ISubscription | null }> => {
	const nameOrId = 'roomId' in keys ? keys.roomId : keys.username;
	if (typeof nameOrId !== 'string') {
		throw new ClientSafeError('error-room-param-not-provided', 'Query param "roomId" or "username" is required');
	}

	const user = await Users.findOneById(uid);
	if (!user) {
		throw new ClientSafeError('error-invalid-user', 'Invalid user', {
			method: 'findDirectMessageRoom',
		});
	}

	const room = await getRoomByNameOrIdWithOptionToJoin({
		user,
		nameOrId,
		type: 'd',
	});

	if (room?.t !== 'd') {
		throw new ClientSafeError('error-room-not-found', 'The required "roomId" param provided does not match any direct message');
	}

	const subscription = await Subscriptions.findOne({ 'rid': room._id, 'u._id': uid });

	return {
		room,
		subscription,
	};
};

type DmDeleteProps =
	| {
			roomId: string;
	  }
	| {
			username: string;
	  };

type DmCloseProps = {
	roomId: string;
};

const isDmDeleteProps = ajv.compile<DmDeleteProps>({
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
				},
			},
			required: ['roomId'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				username: {
					type: 'string',
				},
			},
			required: ['username'],
			additionalProperties: false,
		},
	],
});

const dmDeleteEndpointsProps = {
	summary: 'Delete DM',
	tags: ['Direct Messages'] as const,
	description: `Delete a DM. Permission required: \`view-room-administration\`.

### Changelog
| Version      | Description | 
| ------------ | ------------|
|3.18.0        | Added       |`,
	examples: {
		body: {
			Example: {
				value: {
					roomId: 'hdy9972092873h8s7s0',
				},
			},
		},
		response: {
			400: {
				'Example 1': {
					value: {
						success: false,
						error: `must have required property 'roomId'
 must have required property 'username'
 must match exactly one schema in oneOf [error-invalid-params]`,
						errorType: 'error-invalid-params',
					},
				},
				'Invalid room ID or username': {
					value: {
						success: false,
						error: '[invalid-channel]',
						errorType: 'invalid-channel',
					},
				},
			},
		},
	},
	authRequired: true,
	body: isDmDeleteProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		200: ajv.compile<void>({
			type: 'object',
			properties: {
				success: {
					type: 'boolean',
					enum: [true],
				},
			},
			required: ['success'],
			additionalProperties: false,
		}),
	},
} as const;

const DmClosePropsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

const isDmCloseProps = ajv.compile<DmCloseProps>(DmClosePropsSchema);

const dmCloseEndpointsProps = {
	summary: 'Close DM',
	tags: ['Direct Messages'] as const,
	description: `Removes the direct message from the user's list of direct messages.

### Changelog
| Version      | Description | 
| ------------ | ------------|
| 0.48.0       | Added       |`,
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
				'RoomId is required': {
					value: {
						success: false,
						error: 'Body param "roomId" is required [error-room-param-not-provided]',
						errorType: 'error-room-param-not-provided',
					},
				},
				'Invalid room ID or user is not member of room': {
					value: {
						success: false,
						error: 'The user is not subscribed to the room',
					},
				},
			},
		},
	},
	authRequired: true,
	body: isDmCloseProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		200: ajv.compile<void>({
			type: 'object',
			properties: {
				success: {
					type: 'boolean',
					enum: [true],
				},
			},
			required: ['success'],
			additionalProperties: false,
		}),
	},
};

const dmDeleteAction = <Path extends string>(_path: Path): TypedAction<typeof dmDeleteEndpointsProps, Path> =>
	async function action() {
		const { room } = await findDirectMessageRoom(this.bodyParams, this.userId);

		const canAccess =
			(await canAccessRoomIdAsync(room._id, this.userId)) || (await hasPermissionAsync(this.user, 'view-room-administration'));

		if (!canAccess) {
			throw new ClientSafeError('error-not-allowed', 'Not allowed');
		}

		await eraseRoom(room._id, this.user);

		return API.v1.success();
	};

const dmCloseAction = <Path extends string>(_path: Path): TypedAction<typeof dmCloseEndpointsProps, Path> =>
	async function action() {
		const { roomId } = this.bodyParams;
		if (!roomId) {
			throw new ClientSafeError('error-room-param-not-provided', 'Body param "roomId" is required');
		}
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', {
				method: 'dm.close',
			});
		}
		let subscription;

		const roomExists = !!(await Rooms.findOneById(roomId));
		if (!roomExists) {
			// even if the room doesn't exist, we should allow the user to close the subscription anyways
			subscription = await Subscriptions.findOneByRoomIdAndUserId(roomId, this.userId);
		} else {
			const canAccess = await canAccessRoomIdAsync(roomId, this.userId);
			if (!canAccess) {
				return API.v1.forbidden();
			}

			const { subscription: subs } = await findDirectMessageRoom({ roomId }, this.userId);

			subscription = subs;
		}

		if (!subscription) {
			return API.v1.failure(`The user is not subscribed to the room`);
		}

		if (!subscription.open) {
			return API.v1.failure(`The direct message room, is already closed to the sender`);
		}

		await hideRoomMethod(this.userId, roomId);

		return API.v1.success();
	};

const isDmOpenProps = ajv.compile<{ roomId: string }>({
	type: 'object',
	properties: { roomId: { type: 'string' } },
	required: ['roomId'],
	additionalProperties: false,
});

const dmOpenEndpointsProps = {
	summary: 'Open DM',
	tags: ['Direct Messages'] as const,
	description: `Adds a DM back to the user's list of direct messages.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 0.48.0           | Added       |`,
	examples: {
		body: {
			Example: {
				value: {
					roomId: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
				},
			},
		},
		response: {
			400: {
				'Missing Parameter': {
					value: {
						success: false,
						error: 'Body param "roomId" is required [error-room-param-not-provided]',
						errorType: 'error-room-param-not-provided',
					},
				},
			},
		},
	},
	authRequired: true,
	body: isDmOpenProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		200: ajv.compile<void>({
			type: 'object',
			properties: { success: { type: 'boolean', enum: [true] } },
			required: ['success'],
			additionalProperties: false,
		}),
	},
} as const;

const dmOpenAction = <Path extends string>(_path: Path): TypedAction<typeof dmOpenEndpointsProps, Path> =>
	async function action() {
		const { roomId } = this.bodyParams;
		const canAccess = await canAccessRoomIdAsync(roomId, this.userId);
		if (!canAccess) {
			return API.v1.forbidden();
		}

		const { room, subscription } = await findDirectMessageRoom({ roomId }, this.userId);

		if (!subscription?.open) {
			await openRoom(this.userId, room._id);
		}

		return API.v1.success();
	};

const isDmSetTopicProps = ajv.compile<{ roomId: string; topic?: string }>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		topic: { type: 'string', nullable: true },
	},
	required: ['roomId'],
	additionalProperties: false,
});

const dmSetTopicResponseSchema = ajv.compile<{ topic?: string }>({
	type: 'object',
	properties: {
		topic: { type: 'string', nullable: true },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

const dmSetTopicEndpointsProps = {
	summary: 'Set DM Topic',
	tags: ['Direct Messages'] as const,
	description: `Set the topic of a DM.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 0.48.0           | Added       |`,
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
				Example: {
					value: {
						topic: 'Discuss all of the testing',
						success: true,
					},
				},
			},
			400: {
				Example: {
					value: {
						success: false,
						error: 'Body param "roomId" is required [error-room-param-not-provided]',
						errorType: 'error-room-param-not-provided',
					},
				},
			},
		},
	},
	authRequired: true,
	body: isDmSetTopicProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		200: dmSetTopicResponseSchema,
	},
};

const dmSetTopicAction = <Path extends string>(_path: Path): TypedAction<typeof dmSetTopicEndpointsProps, Path> =>
	async function action() {
		const { roomId, topic } = this.bodyParams;
		if (!roomId) {
			throw new ClientSafeError('error-room-param-not-provided', 'Body param "roomId" is required');
		}
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated');
		}

		const canAccess = await canAccessRoomIdAsync(roomId, this.userId);
		if (!canAccess) {
			return API.v1.forbidden();
		}

		const { room } = await findDirectMessageRoom({ roomId }, this.userId);

		// saveRoomTopic treats undefined and '' identically
		await saveRoomSettings(this.userId, room._id, 'roomTopic', topic ?? '');

		return API.v1.success({
			topic,
		});
	};

type DmCountersProps = {
	roomId: string;
	userId?: string;
};

const isDmCountersProps = ajvQuery.compile<DmCountersProps>({
	type: 'object',
	properties: {
		roomId: { type: 'string' },
		userId: { type: 'string', nullable: true },
	},
	required: ['roomId'],
	additionalProperties: false,
});

const dmCountersResponseSchema = ajv.compile<{
	joined: boolean;
	members: number | null;
	unreads: number | null;
	unreadsFrom: string | null;
	msgs: number | null;
	latest: string | null;
	userMentions: number | null;
}>({
	type: 'object',
	properties: {
		joined: { type: 'boolean' },
		members: { type: 'number', nullable: true },
		unreads: { type: 'number', nullable: true },
		unreadsFrom: { type: 'string', nullable: true },
		msgs: { type: 'number', nullable: true },
		latest: { type: 'string', nullable: true },
		userMentions: { type: 'number', nullable: true },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['joined', 'members', 'unreads', 'unreadsFrom', 'msgs', 'latest', 'userMentions', 'success'],
	additionalProperties: false,
});

const dmCountersEndpointsProps = {
	summary: 'Get DM Counters',
	tags: ['Direct Messages'] as const,
	description: `Gets counters and information of direct messages. Permission required: \`view-room-administration\`.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 0.65.0           | Added       |`,
	examples: {
		response: {
			200: {
				'Example 1': {
					value: {
						joined: true,
						members: 2,
						unreads: 4,
						unreadsFrom: '2023-10-30T20:30:47.975Z',
						msgs: 10,
						latest: '2023-10-30T20:37:17.160Z',
						userMentions: 0,
						success: true,
					},
				},
			},
			400: {
				'Example 1': {
					value: {
						success: false,
						error: 'Query param "roomId" is required [error-room-param-not-provided]',
						errorType: 'error-room-param-not-provided',
					},
				},
			},
		},
	},
	parameterDescriptions: {
		roomId: 'The DM room ID',
		userId: 'The user ID to provide counters for.',
	},
	authRequired: true,
	query: isDmCountersProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		200: dmCountersResponseSchema,
	},
};

const dmCountersAction = <Path extends string>(_path: Path): TypedAction<typeof dmCountersEndpointsProps, Path> =>
	async function action() {
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated');
		}

		const access = await hasPermissionAsync(this.userId, 'view-room-administration');
		const { roomId, userId: ruserId } = this.queryParams;
		if (!roomId) {
			throw new ClientSafeError('error-room-param-not-provided', 'Query param "roomId" is required');
		}
		let user = this.userId;
		let unreads = null;
		let userMentions = null;
		let unreadsFrom = null;
		let joined = false;
		let msgs = null;
		let latest = null;
		let members = null;

		if (ruserId) {
			// Allow a user to query their own counters without admin privileges.
			// Admin permission is required only when querying on behalf of another user.
			if (ruserId !== this.userId && !access) {
				return API.v1.forbidden();
			}
			user = ruserId;
		}
		const canAccess = await canAccessRoomIdAsync(roomId, user);

		if (!canAccess) {
			return API.v1.forbidden();
		}

		const { room, subscription } = await findDirectMessageRoom({ roomId }, user);

		const lm = room?.lm ? new Date(room.lm).toISOString() : new Date(room._updatedAt).toISOString();

		if (subscription) {
			// Expose unread counters only when the requester owns this subscription
			// (i.e. they are querying their own DM) or when they have admin access.
			if (access || subscription.u._id === this.userId) {
				unreads = subscription.unread ?? null;
				if (subscription.ls && room.msgs) {
					unreadsFrom = new Date(subscription.ls).toISOString();
				}
				userMentions = subscription.userMentions ?? null;
			}
			joined = true;
		}

		if (access || joined) {
			msgs = room.msgs;
			latest = lm;
			members = await Users.countActiveUsersByIds(room.uids ?? []);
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
	};

const dmFilesResponseSchema = ajv.compile<PaginatedResult<{ files: IUploadWithUser[] }>>({
	type: 'object',
	properties: {
		files: { type: 'array', items: { type: 'object' } }, // relaxed: IUpload with addUserToFileObj transform
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['files', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const dmFilesEndpointsProps = {
	summary: 'Get DM Files',
	tags: ['Direct Messages'] as const,
	description: `Get all files in a DM. 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
|0.64.0            | Change \`userId\` to \`user\` object in response|
|0.59.0            | Added       |`,
	examples: {
		query: {
			offset: 50,
			count: 50,
			typeGroup: 'images',
			name: 'logo',
		},
		response: {
			200: {
				'Example 1': {
					value: {
						files: [
							{
								_id: '6542e355a2f73c7460e18ef6',
								name: '2023-11-01_21-13-38.snagx',
								size: 652277,
								type: 'application/octet-stream',
								rid: '5fRTXMt7DMJbpPJfhgzvcvpov9G4TxbGFS',
								userId: '5fRTXMt7DMJbpPJfh',
								store: 'GridFS:Uploads',
								_updatedAt: '2023-11-01T23:46:29.216Z',
								complete: true,
								etag: '7qDc9jBurptfmrAxr',
								path: '/file-upload/6542e355a2f73c7460e18ef6/2023-11-01_21-13-38.snagx',
								progress: 1,
								token: 'eAD959d9A8',
								uploadedAt: '2023-11-01T23:46:29.196Z',
								uploading: false,
								url: 'http://localhost:3000/file-upload/6542e355a2f73c7460e18ef6/2023-11-01_21-13-38.snagx',
								typeGroup: 'application',
								user: {
									_id: '5fRTXMt7DMJbpPJfh',
									username: 'test.john',
									name: 'Test John',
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
		onlyConfirmed: 'When truthy, only returns confirmed files, leaving out files that still have an expiration date.',
		offset:
			'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		count:
			'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		typeGroup: `Filter results by the type of file. Available options:
- \`all\`: Return all file types.
- \`image\`: Filter by image files.
- \`video\`: Filter by video files.
- \`audio\`: Filter by audio files.
- \`text\`: Filter by text documents.
- \`application\`: Filter by other file types.`,
		name: 'The name of the file to search for.',
		roomId: 'The roomId of the DM. It is required if `username` is not provided.',
		username: 'The username of the user in the DM. It is required if `roomId` is not provided.',
	},
	authRequired: true,
	query: isDmFileProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		200: dmFilesResponseSchema,
	},
};

const dmFilesAction = <Path extends string>(_path: Path): TypedAction<typeof dmFilesEndpointsProps, Path> =>
	async function action() {
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated');
		}

		const { typeGroup, name, roomId, username, onlyConfirmed } = this.queryParams;

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const { room } = await findDirectMessageRoom(roomId ? { roomId } : { username }, this.userId);

		const canAccess = await canAccessRoomIdAsync(room._id, this.userId);
		if (!canAccess) {
			return API.v1.forbidden();
		}

		const filter = {
			rid: room._id,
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
	};

const dmMembersResponseSchema = ajv.compile<
	PaginatedResult<{
		members: (Pick<IUser, '_id' | 'status' | 'statusText' | 'name' | 'username' | 'utcOffset' | 'federated' | 'sipExtension'> & {
			subscription: Partial<Pick<ISubscription, '_id' | 'status' | 'ts' | 'roles'>>;
		})[];
	}>
>({
	type: 'object',
	properties: {
		members: { type: 'array', items: { type: 'object' } }, // relaxed: projected IUser + subscription info
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['members', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const dmMembersEndpointsProps = {
	summary: 'List DM Members',
	tags: ['Direct Messages'] as const,
	description: `List all the members of a DM. 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Removed the \`query\` parameter.       |
|0.59.0             | Added       |`,
	examples: {
		query: {
			offset: 50,
			count: 50,
		},
		response: {
			200: {
				'Example 1': {
					value: {
						members: [
							{
								_id: '5fRTXMt7DMJbpPJfh',
								username: 'test.john',
								status: 'online',
								name: 'Test John',
								utcOffset: 1,
								statusText: '',
							},
							{
								_id: 'rbAXPnMktTFbNpwtJ',
								username: 'roxie',
								status: 'offline',
								name: 'test test',
								utcOffset: 1,
								statusText: 'On a vacation',
							},
							{
								_id: 'hFDuCPam7sWziWFYa',
								status: 'offline',
								name: 'Hookdeck Write',
								utcOffset: 1,
								username: 'hookdeck.write',
							},
						],
						count: 3,
						offset: 0,
						total: 3,
						success: true,
					},
				},
			},
			400: {
				'Example 1': {
					value: {
						success: false,
						error: `must have required property 'roomId'
 must have required property 'username'
 must match exactly one schema in oneOf [error-invalid-params]`,
						errorType: 'error-invalid-params',
					},
				},
				'Example 2': {
					value: {
						success: false,
						error: '[invalid-channel]',
						errorType: 'invalid-channel',
					},
				},
			},
		},
	},
	parameterDescriptions: {
		filter: 'Text to search the members by, matched against the fields listed in the `Accounts_SearchFields` setting.',
		status: 'Only returns members whose status is one of the given values.',
		offset:
			'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		count:
			'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		roomId: 'The room ID of the DM. It is required if `username` is not provided.',
		username: 'The username of the user in the DM. It is required if `roomId` is not provided.',
	},
	authRequired: true,
	query: isDmMemberProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		200: dmMembersResponseSchema,
	},
};

const dmMembersAction = <Path extends string>(_path: Path): TypedAction<typeof dmMembersEndpointsProps, Path> =>
	async function action() {
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated');
		}

		const { room } = await findDirectMessageRoom(this.queryParams, this.userId);

		const canAccess = await canAccessRoomIdAsync(room._id, this.userId);
		if (!canAccess) {
			return API.v1.forbidden();
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		const { status, filter } = this.queryParams;

		const hidden = await getUsersHiddenFrom(this.userId);
		const extraQuery: Record<string, unknown> = {
			_id: { $in: room.uids },
			...(status && effectiveStatusFilter(status as UserStatus[], hidden)),
		};

		const options: FindOptions<IUser> = {
			projection: {
				_id: 1,
				username: 1,
				name: 1,
				status: 1,
				statusText: 1,
				utcOffset: 1,
				federated: 1,
				sipExtension: 1,
			},
			skip: offset,
			limit: count,
			sort: {
				_updatedAt: -1,
				username: sort?.username ? sort.username : 1,
			},
		};

		const searchFields = settings.get<string>('Accounts_SearchFields').trim().split(',');

		const { cursor, totalCount } = Users.findPaginatedByActiveUsersExcept(filter ?? '', [], options, searchFields, [extraQuery]);

		const [members, total] = await Promise.all([cursor.toArray(), totalCount]);

		// find subscriptions of those users
		const subs = await Subscriptions.findByRoomIdAndUserIds(
			room._id,
			members.map((member) => member._id),
			{ projection: { u: 1, status: 1, ts: 1, roles: 1 } },
		).toArray();

		const subsByUserId = new Map(subs.map((sub) => [sub.u._id, sub]));

		const membersWithSubscriptionInfo = members.map((member) => {
			const sub = subsByUserId.get(member._id);

			const { u: _u, ...subscription } = sub || {};

			return {
				...redactHiddenUser(member, hidden),
				subscription,
			};
		});

		return API.v1.success({
			members: membersWithSubscriptionInfo,
			count: members.length,
			offset,
			total,
		});
	};

const dmMessagesResponseSchema = ajv.compile<{ messages: IMessage[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['messages', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const dmMessagesEndpointsProps = {
	summary: 'List DM Messages',
	tags: ['Direct Messages'] as const,
	description: `List all the messages in a DM. 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 7.0.0  | Added \`mentionIds\`, \`starredIds\`, \`pinned\` query parameters.|         
|0.59.0            | Added       |`,
	examples: {
		query: {
			offset: 50,
			count: 50,
			mentionIds: '838ndhd79w',
			starredIds: 'dud0wu900',
			pinned: 'true',
		},
		response: {
			200: {
				Example: {
					value: {
						messages: [
							{
								_id: 'dGNzxH29pFm4Qhufh',
								rid: '5fRTXMt7DMJbpPJfhgzvcvpov9G4TxbGFS',
								msg: 'DO we have any updates today?',
								ts: '2023-11-01T23:20:57.357Z',
								u: {
									_id: '5fRTXMt7DMJbpPJfh',
									username: 'test.john',
									name: 'Test John',
								},
								_updatedAt: '2023-11-01T23:20:57.406Z',
								urls: [],
								mentions: [],
								channels: [],
								md: [
									{
										type: 'PARAGRAPH',
										value: [
											{
												type: 'PLAIN_TEXT',
												value: 'DO we have any updates today?',
											},
										],
									},
								],
							},
							{
								_id: 'aiaCSRkxPcNGHqvtC',
								rid: '5fRTXMt7DMJbpPJfhgzvcvpov9G4TxbGFS',
								msg: 'Hows it going?',
								ts: '2023-11-01T23:20:51.504Z',
								u: {
									_id: '5fRTXMt7DMJbpPJfh',
									username: 'test.john',
									name: 'Test John',
								},
								_updatedAt: '2023-11-01T23:20:51.549Z',
								urls: [],
								mentions: [],
								channels: [],
								md: [
									{
										type: 'PARAGRAPH',
										value: [
											{
												type: 'PLAIN_TEXT',
												value: 'Hows it going?',
											},
										],
									},
								],
							},
							{
								_id: 'dLjcNr8ovyeCqqJW5',
								rid: '5fRTXMt7DMJbpPJfhgzvcvpov9G4TxbGFS',
								msg: 'Hi buddy',
								ts: '2023-11-01T23:20:47.991Z',
								u: {
									_id: '5fRTXMt7DMJbpPJfh',
									username: 'test.john',
									name: 'Test John',
								},
								_updatedAt: '2023-11-01T23:20:48.085Z',
								urls: [],
								mentions: [],
								channels: [],
								md: [
									{
										type: 'PARAGRAPH',
										value: [
											{
												type: 'PLAIN_TEXT',
												value: 'Hi buddy',
											},
										],
									},
								],
							},
						],
						count: 3,
						offset: 0,
						total: 3,
						success: true,
					},
				},
			},
			400: {
				'Missing Parameter': {
					value: {
						success: false,
						error: `must have required property 'roomId'
 must have required property 'username'
 must match exactly one schema in oneOf [error-invalid-params]`,
						errorType: 'error-invalid-params',
					},
				},
				'Invalid Channel': {
					value: {
						success: false,
						error: '[invalid-channel]',
						errorType: 'invalid-channel',
					},
				},
			},
		},
	},
	parameterDescriptions: {
		offset:
			'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		count:
			'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		roomId: 'The room ID of the DM. It is required if `username` is not provided.',
		username: 'The username of the user in the DM. It is required if `roomId` is not provided.',
		mentionIds:
			'Filter the messages where a user has been mentioned by the userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
		starredIds: 'Filter the messages a user have starred by userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
		pinned: 'Filter pinned messages.',
		sort: `Sort the order in which messages are returned, ascending (\`1\`) or descending (\`-1\`). The options are:
 * \`ts\`: Sort by message timestamp. For example, \`{"ts": -1}\`, this is the default sorting mechanism.
 * \`u.username\`: Sort by username. For example, \`{"u.username": 1}\`.
 * \`msg\`: Sort by message content. For example, \`{"msg": 1}\`.
 * \`_id\`: Sort by message ID. For example, \`{"_id": -1}\`.
 * \`mentions._id\`: Sort by mentioned user IDs. For example, \`{"mentions._id": 1}\`.`,
	},
	authRequired: true,
	query: isDmMessagesProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		200: dmMessagesResponseSchema,
	},
};

const dmMessagesAction = <Path extends string>(_path: Path): TypedAction<typeof dmMessagesEndpointsProps, Path> =>
	async function action() {
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated');
		}

		const { roomId, username, mentionIds, starredIds, pinned } = this.queryParams as {
			roomId?: string;
			username?: string;
			mentionIds?: string;
			starredIds?: string;
			pinned?: string;
		};

		const { room } = await findDirectMessageRoom({ ...(roomId ? { roomId } : { username }) }, this.userId);

		const canAccess = await canAccessRoomIdAsync(room._id, this.userId);
		if (!canAccess) {
			return API.v1.forbidden();
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const parseIds = (ids: string | undefined, field: string) =>
			typeof ids === 'string' && ids ? { [field]: { $in: ids.split(',').map((id) => id.trim()) } } : {};

		const ourQuery = {
			rid: room._id,
			...parseIds(mentionIds, 'mentions._id'),
			...parseIds(starredIds, 'starred._id'),
			...(pinned?.toLowerCase() === 'true' && { pinned: true }),
			_hidden: { $ne: true },
		};
		const sortObj = sort || { ts: -1 };

		const { cursor, totalCount } = Messages.findPaginated(ourQuery, {
			sort: sortObj,
			skip: offset,
			limit: count,
			...(fields && { projection: fields }),
		});

		const [messages, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			messages: await normalizeMessagesForUser(messages, this.userId),
			count: messages.length,
			offset,
			total,
		});
	};

const dmHistoryResponseSchema = ajv.compile<{ messages: IMessage[]; firstUnread?: IMessage; unreadNotLoaded?: number }>({
	type: 'object',
	properties: {
		messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['messages', 'success'],
	additionalProperties: true,
});

const dmHistoryEndpointsProps = {
	summary: 'DM History',
	tags: ['Direct Messages'] as const,
	description: `Retrieves the message history from a direct message.
### Change Log
| Version | Description             |
| ------- | ----------------------- |
| 0.75.0  | Added \`offset\` property |
| 0.48.0  | Added                   |`,
	examples: {
		query: {
			roomId: '6GFJ3tbmHiyHbahmC',
			offset: 50,
			count: 50,
			latest: '2016-09-30T13:42:25.304Z',
			oldest: '2016-05-30T13:42:25.304Z',
			showThreadMessages: 'true',
		},
		response: {
			200: {
				'Example 1': {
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
			400: {
				'Example 1': {
					value: {
						success: false,
						error: "must have required property 'roomId' [error-invalid-params]",
						errorType: 'error-invalid-params',
					},
				},
				'Example 2': {
					value: {
						success: false,
						error: '[invalid-channel]',
						errorType: 'invalid-channel',
					},
				},
			},
		},
	},
	parameterDescriptions: {
		roomId: 'The room ID.',
		offset:
			'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		count:
			'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		latest: 'The end of time range of messages to retrieve.',
		oldest: 'The start of the time range of messages to retrieve.',
		inclusive: 'Whether messages which land on the `latest` and `oldest` dates should be included.',
		showThreadMessages: 'Choose to display thread message in the message history.',
		unreads: 'Whether the number of unread messages should be included.',
	},
	authRequired: true,
	query: isDmHistoryProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		200: dmHistoryResponseSchema,
	},
};

const dmHistoryAction = <Path extends string>(_path: Path): TypedAction<typeof dmHistoryEndpointsProps, Path> =>
	async function action() {
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated');
		}

		const { offset = 0, count = 20 } = await getPaginationItems(this.queryParams);
		const { roomId, latest, oldest, inclusive, unreads, showThreadMessages } = this.queryParams;

		if (!roomId) {
			throw new ClientSafeError('error-room-param-not-provided', 'Query param "roomId" is required');
		}
		const { room } = await findDirectMessageRoom({ roomId }, this.userId);

		const objectParams = {
			rid: room._id,
			fromUserId: this.userId,
			latest: latest ? new Date(latest) : new Date(),
			oldest: oldest ? new Date(oldest) : undefined,
			inclusive: inclusive === 'true',
			offset,
			count,
			unreads: unreads === 'true',
			showThreadMessages: showThreadMessages === 'true',
		};

		const result = await getChannelHistory(objectParams);

		if (!result) {
			return API.v1.forbidden();
		}

		return API.v1.success(result as { messages: IMessage[]; firstUnread?: IMessage; unreadNotLoaded?: number });
	};

const dmCreateResponseSchema = ajv.compile<{ room: Pick<IRoom, '_id' | 't' | 'usernames'> & { rid: string } }>({
	type: 'object',
	properties: {
		room: {
			type: 'object',
			properties: {
				_id: { type: 'string' },
				rid: { type: 'string' },
				t: { type: 'string', enum: ['d'] },
				usernames: { type: 'array', items: { type: 'string' } },
			},
			required: ['_id', 'rid', 't', 'usernames'],
			additionalProperties: false,
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['room', 'success'],
	additionalProperties: false,
});

const paginatedMessagesResponseSchema = ajv.compile<{ messages: IMessage[]; offset: number; count: number; total: number }>({
	type: 'object',
	properties: {
		messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['messages', 'offset', 'count', 'total', 'success'],
	additionalProperties: false,
});

const paginatedImsResponseSchema = ajv.compile<{ ims: IRoom[]; offset: number; count: number; total: number }>({
	type: 'object',
	properties: {
		ims: { type: 'array', items: { type: 'object' } }, // relaxed: IRoom with lastMessage compose
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['ims', 'offset', 'count', 'total', 'success'],
	additionalProperties: false,
});

const dmMessagesOthersEndpointsProps = {
	summary: 'Message Others',
	tags: ['Direct Messages'] as const,
	description: `Retrieves the messages from any direct message in the server.  For this method to work, navigate to  **Manage > Workspace > Settings > General > REST API > Enable Direct Message History Endpoint** and enable it. 

Permission required: \`view-room-administration\`.

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
|0.50.0  | Added                   |`,
	examples: {
		query: {
			roomId: '6GFJ3tbmHiyHbahmC',
			offset: 50,
			count: 50,
		},
		response: {
			200: {
				'Example 1': {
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
			400: {
				'Example 1': {
					value: {
						success: false,
						error: 'This endpoint is disabled [error-endpoint-disabled]',
						errorType: 'error-endpoint-disabled',
						details: {
							route: '/api/v1/dm.messages.others',
						},
					},
				},
				'Example 2': {
					value: {
						success: false,
						error: 'The parameter "roomId" is required [error-roomid-param-not-provided]',
						errorType: 'error-roomid-param-not-provided',
					},
				},
				'Example 3': {
					value: {
						success: false,
						error: 'No direct message room found by the id of: john [error-room-not-found]',
						errorType: 'error-room-not-found',
					},
				},
			},
		},
	},
	parameterDescriptions: {
		roomId: 'The room ID.',
		offset:
			'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		count:
			'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
	},
	authRequired: true as const,
	permissionsRequired: ['view-room-administration'],
	response: {
		200: paginatedMessagesResponseSchema,
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
	},
};

const dmMessagesOthersAction = <Path extends string>(_name: Path): TypedAction<typeof dmMessagesOthersEndpointsProps, Path> =>
	async function action() {
		if (settings.get('API_Enable_Direct_Message_History_EndPoint') !== true) {
			throw new ClientSafeError('error-endpoint-disabled', 'This endpoint is disabled', {
				route: '/api/v1/im.messages.others',
			});
		}

		const { roomId } = this.queryParams;
		if (!roomId) {
			throw new ClientSafeError('error-roomid-param-not-provided', 'The parameter "roomId" is required');
		}

		const room = await Rooms.findOneById<Pick<IRoom, '_id' | 't'>>(roomId, { projection: { _id: 1, t: 1 } });
		if (room?.t !== 'd') {
			// oxlint-disable-next-line typescript/restrict-template-expressions -- TODO: the endpoint declares no query schema, so queryParams is typed never; adding one makes it reject requests it accepts today
			throw new ClientSafeError('error-room-not-found', `No direct message room found by the id of: ${roomId}`);
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();
		const ourQuery = { rid: room._id };

		const { cursor, totalCount } = Messages.findPaginated<IMessage>(ourQuery, {
			sort: sort || { ts: -1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [msgs, total] = await Promise.all([cursor.toArray(), totalCount]);

		if (!msgs) {
			throw new ClientSafeError('error-no-messages', 'No messages found');
		}

		return API.v1.success({
			messages: await normalizeMessagesForUser(msgs, this.userId),
			offset,
			count: msgs.length,
			total,
		});
	};

const dmListEndpointsProps = {
	summary: 'List DMs',
	tags: ['Direct Messages'] as const,
	description: `List all the DMs of the authenticated user. 

### Change Log

| Version | Description                                  |
| ------- | -------------------------------------------- |
|9.0.0   | Removed the \`fields\` parameter.       |
| 0.67.0  | Remove \`query\` parameter support.            |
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
				'Example 1': {
					value: {
						ims: [
							{
								_id: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
								t: 'd',
								usernames: ['roxie', 'test.john'],
								usersCount: 2,
								msgs: 10,
								ts: '2023-07-11T01:37:04.552Z',
								uids: ['5fRTXMt7DMJbpPJfh', 'rbAXPnMktTFbNpwtJ'],
								encrypted: true,
								default: false,
								ro: false,
								sysMes: true,
								_updatedAt: '2023-10-30T20:37:17.317Z',
								_USERNAMES: ['test.test', 'test.test'],
								e2eKeyId: 'eyJhbGciOiJB',
								lastMessage: {
									_id: 'qpx24HcNoTZCoj7jZ',
									rid: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
									msg: 'gvjkbvjjgi',
									ts: '2023-10-30T20:37:17.160Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									_updatedAt: '2023-10-30T20:37:17.267Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'gvjkbvjjgi',
												},
											],
										},
									],
								},
								lm: '2023-10-30T20:37:17.160Z',
								topic: 'Discuss all of the testing',
							},
							{
								_id: '65400fc3a2f73c7460e18e9f',
								t: 'd',
								usernames: ['roxie', 'hookdeck.write', 'test.john'],
								usersCount: 3,
								msgs: 8,
								ts: '2023-10-30T20:19:15.092Z',
								uids: ['5fRTXMt7DMJbpPJfh', 'hFDuCPam7sWziWFYa', 'rbAXPnMktTFbNpwtJ'],
								encrypted: true,
								default: false,
								ro: false,
								sysMes: true,
								_updatedAt: '2023-10-30T20:36:41.696Z',
								_USERNAMES: ['roxie', 'hookdeck.write', 'test.john'],
								topic: 'Discuss all of the testing',
								lastMessage: {
									_id: 'dgDTvDAXN4eCLptr8',
									rid: '65400fc3a2f73c7460e18e9f',
									msg: '@test.john',
									ts: '2023-10-30T20:36:41.494Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									_updatedAt: '2023-10-30T20:36:41.613Z',
									urls: [],
									mentions: [
										{
											_id: '5fRTXMt7DMJbpPJfh',
											username: 'test.john',
											name: 'Test John',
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
														value: 'test.john',
													},
												},
											],
										},
									],
								},
								lm: '2023-10-30T20:36:41.494Z',
							},
						],
						offset: 0,
						count: 2,
						total: 2,
						success: true,
					},
				},
			},
		},
	},
	parameterDescriptions: {
		offset:
			'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		count:
			'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
	},
	authRequired: true as const,
	response: {
		200: paginatedImsResponseSchema,
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
	},
};

const dmListAction = <Path extends string>(_name: Path): TypedAction<typeof dmListEndpointsProps, Path> =>
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort = { name: 1 }, fields } = await this.parseJsonQuery();

		// TODO: CACHE: Add Breaking notice since we removed the query param

		const subscriptions = await Subscriptions.find({ 'u._id': this.userId, 't': 'd' }, { projection: { rid: 1 } })
			.map((item) => item.rid)
			.toArray();

		const { cursor, totalCount } = Rooms.findPaginated(
			{ t: 'd', _id: { $in: subscriptions } },
			{
				sort,
				skip: offset,
				limit: count,
				projection: fields,
			},
		);

		const [ims, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			ims: await Promise.all(ims.map((room: IRoom) => composeRoomWithLastMessage(room, this.userId))),
			offset,
			count: ims.length,
			total,
		});
	};

const dmListEveryoneEndpointsProps = {
	summary: 'List All DMs',
	tags: ['Direct Messages'] as const,
	description: `List all DMs in the workspace.  

Permission required:\`view-room-administration\`.

### Changelog
| Version      | Description | 
| ------------ | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
|0.49.0        | Added       |`,
	examples: {
		query: {
			offset: 50,
			count: 50,
		},
		response: {
			200: {
				'Example 1': {
					value: {
						ims: [
							{
								_id: 'rYhzFRd2QZjNwAAXXrocket.cat',
								t: 'd',
								usernames: ['rocket.cat', 'rodriq'],
								usersCount: 2,
								msgs: 20,
								ts: '2023-01-25T02:00:18.095Z',
								uids: ['rYhzFRd2QZjNwAAXX', 'rocket.cat'],
								default: false,
								ro: false,
								sysMes: true,
								_updatedAt: '2023-06-22T02:00:10.474Z',
								_USERNAMES: ['rocket.cat', 'rodriq'],
								lastMessage: {
									rid: 'rYhzFRd2QZjNwAAXXrocket.cat',
									msg: `*Update your Rocket.Chat*
New version available (6.2.8)
https://github.com/RocketChat/Rocket.Chat/releases/tag/6.2.8`,
									ts: '2023-06-22T02:00:10.367Z',
									u: {
										_id: 'rocket.cat',
										username: 'rocket.cat',
										name: 'Rocket.Cat',
									},
									_id: 'T2KoWNeAgJM4zvTvt',
									_updatedAt: '2023-06-22T02:00:10.453Z',
									urls: [
										{
											url: 'https://github.com/RocketChat/Rocket.Chat/releases/tag/6.2.8',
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
													value: 'New version available (6.2.8)',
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
															value: 'https://github.com/RocketChat/Rocket.Chat/releases/tag/6.2.8',
														},
														label: [
															{
																type: 'PLAIN_TEXT',
																value: 'https://github.com/RocketChat/Rocket.Chat/releases/tag/6.2.8',
															},
														],
													},
												},
											],
										},
									],
								},
								lm: '2023-06-22T02:00:10.367Z',
							},
							{
								_id: '6xia7f5JEYM4Fjxzt',
								t: 'd',
								usernames: ['rodriq'],
								usersCount: 2,
								msgs: 0,
								ts: '2023-01-30T11:43:22.047Z',
								uids: ['rYhzFRd2QZjNwAAXX'],
								default: false,
								ro: false,
								sysMes: true,
								_updatedAt: '2023-01-31T14:40:37.483Z',
								_USERNAMES: ['rodriq'],
								lm: '2023-01-30T11:43:30.046Z',
							},
						],
						offset: 0,
						count: 2,
						total: 2,
						success: true,
					},
				},
			},
		},
	},
	parameterDescriptions: {
		offset:
			'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		count:
			'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
	},
	authRequired: true as const,
	permissionsRequired: ['view-room-administration'],
	response: {
		200: paginatedImsResponseSchema,
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
	},
};

const dmListEveryoneAction = <Path extends string>(_name: Path): TypedAction<typeof dmListEveryoneEndpointsProps, Path> =>
	async function action() {
		const { offset, count }: { offset: number; count: number } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const { cursor, totalCount } = Rooms.findPaginated(
			{ t: 'd' },
			{
				sort: sort || { name: 1 },
				skip: offset,
				limit: count,
				projection: fields,
			},
		);

		const [rooms, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			ims: await Promise.all(rooms.map((room: IRoom) => composeRoomWithLastMessage(room, this.userId))),
			offset,
			count: rooms.length,
			total,
		});
	};

const dmCreateEndpointsProps = {
	summary: 'Create DM',
	tags: ['Direct Messages'] as const,
	description: `Create a direct message session with another user or more than one user.

The username must belong to a user in the workspace, unless it is a federated username and federation is enabled. 

### Changelog
| Version | Description              |
| ------- | ------------------------ |
| 9.0.0   | Required the \`create-d-other-users\` permission instead of \`view-room-administration\` to use \`excludeSelf\`. Limited the response \`room\` object to \`_id\`, \`rid\`, \`t\`, and \`usernames\`. Rejected usernames that do not exist instead of creating the room without them. |
| 3.18.0  | Added excludeSelf option |
| 3.1.0   | Added usernames fields   |
| 0.59.0  | Added                    |`,
	examples: {
		body: {
			'Example': {
				value: {
					username: 'kim.dok',
				},
			},
			'Exclude Self': {
				value: {
					usernames: 'kim.dok,g1',
					excludeSelf: true,
				},
			},
		},
		response: {
			200: {
				'Example': {
					value: {
						room: {
							_id: '6a1f0c9e2b7d4e8f9a3c5b21',
							t: 'd',
							rid: '6a1f0c9e2b7d4e8f9a3c5b21',
							usernames: ['g1', 'rocket.cat'],
						},
						success: true,
					},
				},
				'Exclude Self': {
					value: {
						room: {
							_id: '64f1a2b3c4d5e6f708192a3b',
							rid: '64f1a2b3c4d5e6f708192a3b',
							t: 'd',
							usernames: ['kim.dok', 'g1'],
						},
						success: true,
					},
				},
			},
			400: {
				'Empty Usernames': {
					value: {
						success: false,
						error: 'invalid username',
					},
				},
				'Missing parameter': {
					value: {
						success: false,
						error: `must have required property 'usernames'
 must have required property 'username'
 must match exactly one schema in oneOf`,
						errorType: 'error-invalid-params',
					},
				},
				'Invalid User': {
					value: {
						success: false,
						error: 'Invalid user [error-invalid-user]',
						errorType: 'error-invalid-user',
						details: {
							method: 'createDirectMessage',
						},
					},
				},
				'Permission Error': {
					value: {
						success: false,
						error: 'Not allowed [error-not-allowed]',
						errorType: 'error-not-allowed',
						details: {
							method: 'createDirectMessage',
						},
					},
				},
			},
		},
	},
	authRequired: true,
	body: isDmCreateProps,
	response: {
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		200: dmCreateResponseSchema,
	},
} as const;

const dmCreateAction = <Path extends string>(_path: Path): TypedAction<typeof dmCreateEndpointsProps, Path> =>
	async function action() {
		const users =
			'username' in this.bodyParams
				? [this.bodyParams.username]
				: this.bodyParams.usernames.split(',').map((username: string) => username.trim());

		if (this.bodyParams.excludeSelf && !(await hasPermissionAsync(this.userId, 'create-d-other-users'))) {
			throw new ClientSafeError('error-not-allowed', 'Not allowed', {
				method: 'createDirectMessage',
			});
		}

		const room = await createDirectMessage(users, this.userId, this.bodyParams.excludeSelf);

		return API.v1.success({
			room: {
				_id: room.rid,
				rid: room.rid,
				t: 'd' as const,
				usernames: room.usernames,
			},
		});
	};

const dmLeaveEndpointsProps = {
	summary: 'Leave a Direct Message',
	tags: ['Direct Messages'] as const,
	authRequired: true,
	body: isDmLeaveProps,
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
} as const;

const dmLeaveAction = <Path extends string>(_path: Path): TypedAction<typeof dmLeaveEndpointsProps, Path> =>
	async function action() {
		const { room } = await findDirectMessageRoom(
			'roomId' in this.bodyParams ? { roomId: this.bodyParams.roomId } : { username: this.bodyParams.roomName },
			this.userId,
		);

		await leaveRoomMethod(this.user, room._id);

		return API.v1.success();
	};

const dmBlockUserEndpointsProps = {
	summary: 'Block User in DM',
	tags: ['Direct Messages'] as const,
	description: `Blocks or unblocks the other user in a direct message room. This endpoint replaces the \`blockUser\` and \`unblockUser\` DDP methods, which were removed in 9.0.0.

### Changelog
| Version      | Description |
| ------------ | ------------|
| 8.6.0        | Added       |`,
	examples: {
		body: {
			'Block User': {
				value: {
					roomId: 'ByehQjC44FwMeiLbX',
					block: true,
				},
			},
			'Unblock User': {
				value: {
					roomId: 'ByehQjC44FwMeiLbX',
					block: false,
				},
			},
		},
		response: {
			400: {
				'Invalid room': {
					value: {
						success: false,
						error: '[invalid-channel]',
						errorType: 'invalid-channel',
					},
				},
			},
		},
	},
	authRequired: true,
	body: isDmBlockUserProps,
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
} as const;

const dmBlockUserAction = <Path extends string>(_path: Path): TypedAction<typeof dmBlockUserEndpointsProps, Path> =>
	async function action() {
		const { roomId, block } = this.bodyParams;
		const { room } = await findDirectMessageRoom({ roomId }, this.userId);

		const blocked = room.uids?.find((uid) => uid !== this.userId);
		if (!blocked) {
			throw new ClientSafeError('error-invalid-room', 'Invalid room', { method: 'im.blockUser' });
		}

		if (block) {
			await blockUserMethod(this.userId, { rid: room._id, blocked });
		} else {
			await unblockUserMethod(this.userId, { rid: room._id, blocked });
		}

		return API.v1.success();
	};

const dmEndpoints = API.v1
	.post('im.delete', dmDeleteEndpointsProps, dmDeleteAction('im.delete'))
	.post('dm.delete', dmDeleteEndpointsProps, dmDeleteAction('dm.delete'))
	.post('dm.close', dmCloseEndpointsProps, dmCloseAction('dm.close'))
	.post('im.close', dmCloseEndpointsProps, dmCloseAction('im.close'))
	.post('dm.create', dmCreateEndpointsProps, dmCreateAction('dm.create'))
	.post('im.create', dmCreateEndpointsProps, dmCreateAction('im.create'))
	.post('dm.open', dmOpenEndpointsProps, dmOpenAction('dm.open'))
	.post('im.open', dmOpenEndpointsProps, dmOpenAction('im.open'))
	.post('dm.setTopic', dmSetTopicEndpointsProps, dmSetTopicAction('dm.setTopic'))
	.post('im.setTopic', dmSetTopicEndpointsProps, dmSetTopicAction('im.setTopic'))
	.get('dm.counters', dmCountersEndpointsProps, dmCountersAction('dm.counters'))
	.get('im.counters', dmCountersEndpointsProps, dmCountersAction('im.counters'))
	.get('dm.files', dmFilesEndpointsProps, dmFilesAction('dm.files'))
	.get('im.files', dmFilesEndpointsProps, dmFilesAction('im.files'))
	.get('dm.members', dmMembersEndpointsProps, dmMembersAction('dm.members'))
	.get('im.members', dmMembersEndpointsProps, dmMembersAction('im.members'))
	.get('dm.messages', dmMessagesEndpointsProps, dmMessagesAction('dm.messages'))
	.get('im.messages', dmMessagesEndpointsProps, dmMessagesAction('im.messages'))
	.get('dm.history', dmHistoryEndpointsProps, dmHistoryAction('dm.history'))
	.get('im.history', dmHistoryEndpointsProps, dmHistoryAction('im.history'))
	.get('dm.messages.others', dmMessagesOthersEndpointsProps, dmMessagesOthersAction('dm.messages.others'))
	.get('im.messages.others', dmMessagesOthersEndpointsProps, dmMessagesOthersAction('im.messages.others'))
	.get('dm.list', dmListEndpointsProps, dmListAction('dm.list'))
	.get('im.list', dmListEndpointsProps, dmListAction('im.list'))
	.get('dm.list.everyone', dmListEveryoneEndpointsProps, dmListEveryoneAction('dm.list.everyone'))
	.get('im.list.everyone', dmListEveryoneEndpointsProps, dmListEveryoneAction('im.list.everyone'))
	.post('im.leave', dmLeaveEndpointsProps, dmLeaveAction('im.leave'))
	.post('dm.leave', dmLeaveEndpointsProps, dmLeaveAction('dm.leave'))
	.post('im.blockUser', dmBlockUserEndpointsProps, dmBlockUserAction('im.blockUser'))
	.post('dm.blockUser', dmBlockUserEndpointsProps, dmBlockUserAction('dm.blockUser'));

export type DmEndpoints = ExtractRoutesFromAPI<typeof dmEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends DmEndpoints {}
}
