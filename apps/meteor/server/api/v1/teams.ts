import { AbacContractError, AbacErrorCode } from '@rocket.chat/abac';
import { Team } from '@rocket.chat/core-services';
import type { ITeamAutocompleteResult, ITeamMemberInfo } from '@rocket.chat/core-services';
import type { IRoom, ITeam, IUser, UserStatus } from '@rocket.chat/core-typings';
import { Users, Rooms, Subscriptions } from '@rocket.chat/models';
import {
	ajv,
	isTeamsAddMembersProps,
	isTeamsAddRoomsProps,
	isTeamsAutocompleteProps,
	isTeamsConvertToChannelProps,
	isTeamsCreateProps,
	isTeamsDeleteProps,
	isTeamsInfoProps,
	isTeamsLeaveProps,
	isTeamsListChildrenProps,
	isTeamsListRoomsOfUserProps,
	isTeamsListRoomsProps,
	isTeamsMembersProps,
	isTeamsRemoveMemberProps,
	isTeamsRemoveRoomProps,
	isTeamsUpdateMemberProps,
	isTeamsUpdateProps,
	isTeamsUpdateRoomProps,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';

import { canAccessRoomAsync } from '../../lib/authorization';
import { hasPermissionAsync, hasAtLeastOnePermissionAsync, hasAllPermissionAsync } from '../../lib/authorization/hasPermission';
import { eraseRoom } from '../../lib/eraseRoom';
import { assertCanRemoveRoomAbacAttributes, removeRoomAbacAttributes } from '../../lib/rooms/removeRoomAbacAttributes';
import { removeUserFromRoom } from '../../lib/rooms/removeUserFromRoom';
import { toAbacAttributeDefinitions } from '../../lib/rooms/toAbacAttributeDefinitions';
import { effectiveStatusFilter } from '../../lib/statusVisibility/effectiveStatus';
import { getUsersHiddenFrom, redactHiddenMembers } from '../../lib/statusVisibility/hiddenUsers';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { eraseTeam } from '../lib/eraseTeam';
import { getPaginationItems } from '../lib/getPaginationItems';

const paginatedTeamsResponseSchema = ajv.compile<{ teams: ITeam[]; total: number; count: number; offset: number }>({
	type: 'object',
	properties: {
		teams: { type: 'array', items: { type: 'object' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['teams', 'total', 'count', 'offset', 'success'],
	additionalProperties: false,
});

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const roomRoleAssignmentPermissions = new Map([
	['owner', 'set-owner'],
	['moderator', 'set-moderator'],
	['leader', 'set-leader'],
]);

const canChangeTeamRoles = async (user: IUser, roomId: IRoom['_id'], roles: Iterable<string>): Promise<boolean> => {
	const roomPermissions = new Set<string>();
	const globalPermissions = new Set<string>();

	for (const role of roles) {
		if (role === 'member') {
			continue;
		}

		const roomPermission = roomRoleAssignmentPermissions.get(role);
		if (roomPermission) {
			roomPermissions.add(roomPermission);
			continue;
		}

		globalPermissions.add('access-permissions');
		if (role === 'admin') {
			globalPermissions.add('assign-admin-role');
		}
	}

	return (await hasAllPermissionAsync(user, [...roomPermissions], roomId)) && hasAllPermissionAsync(user, [...globalPermissions]);
};

const teamsEndpoints = API.v1
	.get(
		'teams.list',
		{
			summary: 'Get List of Teams',
			tags: ['Teams'],
			description: `Lists the public and private teams the request sender is part of.

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`query\` parameter.       |`,
			examples: {
				query: {
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						Success: {
							value: {
								teams: [
									{
										_id: '63f3efc4b000b6b6d86704b2',
										name: 'test-audit',
										type: 0,
										createdAt: '2023-02-20T22:10:12.733Z',
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'test.test',
										},
										_updatedAt: '2023-02-20T22:10:12.843Z',
										roomId: '6GFJ3tbmHiyHbahmC',
										rooms: 0,
										numberOfUsers: 2,
									},
									{
										_id: '65149c7ea2f73c7460e18cab',
										name: 'messages',
										type: 0,
										createdAt: '2023-09-27T21:19:58.972Z',
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
										},
										_updatedAt: '2023-09-27T21:19:59.038Z',
										roomId: '6513afeda2f73c7460e18c86',
										rooms: 0,
										numberOfUsers: 2,
									},
								],
								total: 2,
								count: 2,
								offset: 0,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			response: {
				200: paginatedTeamsResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const { records, total } = await Team.list(this.userId, { offset, count }, { sort });

			return API.v1.success({
				teams: records,
				total,
				count: records.length,
				offset,
			});
		},
	)
	.get(
		'teams.listAll',
		{
			summary: 'Get List of All Teams',
			tags: ['Teams'],
			description: `Lists all the teams and their information.

Permission required: \`view-all-teams\``,
			examples: {
				query: {
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						Success: {
							value: {
								teams: [
									{
										_id: '63f3efc4b000b6b6d86704b2',
										name: 'test-audit',
										type: 0,
										createdAt: '2023-02-20T22:10:12.733Z',
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'test.test',
										},
										_updatedAt: '2023-02-20T22:10:12.843Z',
										roomId: '6GFJ3tbmHiyHbahmC',
										rooms: 0,
										numberOfUsers: 2,
									},
									{
										_id: '6435624052492a08c3a756fd',
										name: 'Test-team',
										type: 0,
										createdAt: '2023-04-11T13:36:00.496Z',
										createdBy: {
											_id: 'rYhzFRd2QZjNwAAXX',
											username: 'rodriq',
										},
										_updatedAt: '2023-04-11T13:36:00.855Z',
										roomId: 'h5gPM3Wpip8nEFwbu',
										rooms: 0,
										numberOfUsers: 2,
									},
									{
										_id: '65149c7ea2f73c7460e18cab',
										name: 'messages',
										type: 0,
										createdAt: '2023-09-27T21:19:58.972Z',
										createdBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
										},
										_updatedAt: '2023-09-27T21:19:59.038Z',
										roomId: '6513afeda2f73c7460e18c86',
										rooms: 0,
										numberOfUsers: 2,
									},
								],
								total: 3,
								count: 3,
								offset: 0,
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
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			permissionsRequired: ['view-all-teams'],
			response: {
				200: paginatedTeamsResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);

			const { records, total } = await Team.listAll({ offset, count });

			return API.v1.success({
				teams: records,
				total,
				count: records.length,
				offset,
			});
		},
	)
	.post(
		'teams.create',
		{
			summary: 'Create a New Team',
			tags: ['Teams'],
			description: `Create a new public or private team in the workspace.

Permission required: \`create-team\`. When you create a team from an existing room by passing \`room.id\`, you also need the \`edit-room\` permission for that room. To create an ABAC-managed private team with \`abacAttributes\`, you also need the \`create-abac-managed-room\` permission.

While **Enforce ABAC across all workspace rooms** is on, new private teams must be ABAC-managed and carry every attribute listed in **Attributes required in all ABAC rooms**.

Creating a team from an existing room with \`room.id\` removes that room's ABAC attributes and records the removal in the ABAC audit log. If the room has attributes, you also need the \`abac-management\` and \`manage-abac-admin-rooms\` permissions or \`edit-room-abac-attributes\` in that room.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Creating a team from an existing room removes the room's ABAC attributes. |
| 9.0.0   | Added the \`abacAttributes\` parameter and the \`skippedMembers\` response field. |
| 8.7.0   | Enforced room permission checks when creating a team from an existing room. |
| 3.13.0  | Added |`,
			examples: {
				body: {
					'Create a public team': {
						value: {
							name: 'teamName',
							type: 0,
							members: ['8dugqGhuRvCBLdZft'],
							room: {
								readOnly: true,
							},
							sidepanel: {
								items: ['discussions', 'channels'],
							},
						},
					},
					'Create a team from an existing room': {
						value: {
							name: 'teamName',
							type: 0,
							room: {
								id: '6513afeda2f73c7460e18c86',
							},
						},
					},
					'Create an ABAC-managed private team': {
						value: {
							name: 'secret-projects-team',
							type: 1,
							members: ['aB3dE5fG7hJ9kL1mN'],
							abacAttributes: {
								clearance: ['secret'],
							},
						},
					},
				},
				response: {
					200: {
						'Team created': {
							value: {
								team: {
									_id: '651619e3a2f73c7460e18cc5',
									name: 'teamName',
									type: 0,
									createdAt: '2023-09-29T00:27:15.189Z',
									createdBy: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
									},
									_updatedAt: '2023-09-29T00:27:15.189Z',
									roomId: '651619e3a2f73c7460e18cc7',
								},
								success: true,
							},
						},
						'ABAC-managed private team created': {
							value: {
								team: {
									_id: '6720f2b4c4d5e6f7a8b9c0e2',
									name: 'secret-projects-team',
									type: 1,
									createdAt: '2026-10-28T15:25:40.117Z',
									createdBy: {
										_id: 'aB3dE5fG7hJ9kL1mN',
										username: 'jane.doe',
									},
									_updatedAt: '2026-10-28T15:25:40.117Z',
									roomId: '6720f2b4c4d5e6f7a8b9c0e4',
								},
								skippedMembers: ['john.roe', 'max.poe'],
								success: true,
							},
						},
					},
					400: {
						'Invalid team type': {
							value: {
								success: false,
								error: 'must be equal to one of the allowed values',
								errorType: 'error-invalid-params',
							},
						},
						'ABAC not enabled': {
							value: {
								success: false,
								error: 'error-abac-not-enabled',
								errorType: 'error-abac-not-enabled',
							},
						},
						'ABAC attributes on a public team': {
							value: {
								success: false,
								error: 'error-abac-attributes-private-rooms-only',
								errorType: 'error-abac-attributes-private-rooms-only',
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
						'ABAC attributes with an existing room': {
							value: {
								success: false,
								error: 'error-abac-attributes-room-conversion',
								errorType: 'error-abac-attributes-room-conversion',
							},
						},
						'ABAC attributes with another owner': {
							value: {
								success: false,
								error: 'error-abac-attributes-owner-must-be-caller',
								errorType: 'error-abac-attributes-owner-must-be-caller',
							},
						},
					},
					403: {
						'Missing room permissions': {
							value: {
								success: false,
								error: 'forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['create-team'],
			body: isTeamsCreateProps,
			response: {
				200: ajv.compile<{ team: ITeam; skippedMembers?: string[] }>({
					type: 'object',
					properties: {
						team: { type: 'object' },
						skippedMembers: { type: 'array', items: { type: 'string' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['team', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { name, type, members, room, owner, abacAttributes } = this.bodyParams;

			if (room?.id && !(await hasAllPermissionAsync(this.user, ['create-team', 'edit-room'], room.id))) {
				return API.v1.forbidden();
			}

			if (abacAttributes) {
				if (!settings.get('ABAC_Enabled')) {
					throw new AbacContractError(AbacErrorCode.NotEnabled);
				}
				if (room?.id) {
					throw new AbacContractError(AbacErrorCode.AttributesRoomConversion);
				}
				if (owner && owner !== this.userId) {
					throw new AbacContractError(AbacErrorCode.AttributesOwnerMustBeCaller);
				}
			}

			const { skippedMembers, ...team } = await Team.create(this.userId, {
				team: {
					name,
					type,
				},
				room: room as Parameters<typeof Team.create>[1]['room'],
				members,
				owner,
				abacAttributes: toAbacAttributeDefinitions(abacAttributes),
			});

			return API.v1.success({ team, ...(skippedMembers && { skippedMembers }) });
		},
	);

const getTeamByIdOrName = async (params: { teamId: string } | { teamName: string }): Promise<ITeam | null> => {
	if ('teamId' in params && params.teamId) {
		return Team.getOneById<ITeam>(params.teamId);
	}

	if ('teamName' in params && params.teamName) {
		return Team.getOneByName(params.teamName);
	}

	return null;
};

API.v1.post(
	'teams.convertToChannel',
	{
		summary: 'Convert Team to Channel',
		tags: ['Teams'],
		description: `Convert a team to a channel. Permission required: \`convert-team\`

The team's main room loses its ABAC attributes in this operation. The removal is recorded in the ABAC audit log as an \`abac.object.attributes.removed\` event for the room, with \`reason\` \`api\` and \`change\` \`all-deleted\`. If the team room has attributes, you also need the \`abac-management\` and \`manage-abac-admin-rooms\` permissions or \`edit-room-abac-attributes\` in the team room. Otherwise the request fails with \`error-abac-not-authorized-to-modify-room\` before anything changes.
Rooms that leave the team keep their attributes.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Converting a team to a channel removes the team room's ABAC attributes. |`,
		examples: {
			body: {
				Example: {
					value: {
						teamId: '612b8ae982d286c3d1f5db31',
					},
				},
			},
			response: {
				400: {
					'Invalid Team Id': {
						value: {
							success: false,
							error: 'team-does-not-exist',
						},
					},
					'Team Id or Team name is required': {
						value: {
							success: false,
							error: 'missing-teamId-or-teamName',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isTeamsConvertToChannelProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { roomsToRemove = [] } = this.bodyParams;

		const team = await getTeamByIdOrName(this.bodyParams);

		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasPermissionAsync(this.user, 'convert-team', team.roomId))) {
			return API.v1.forbidden();
		}

		const teamRoom = await Rooms.findOneById<Pick<IRoom, '_id' | 'name' | 'abacAttributes'>>(team.roomId, {
			projection: { name: 1, abacAttributes: 1 },
		});
		if (teamRoom) {
			await assertCanRemoveRoomAbacAttributes(teamRoom, this.user);
		}

		const rooms = await Team.getMatchingTeamRooms(team._id, roomsToRemove);

		if (rooms.length) {
			for (const room of rooms) {
				await eraseRoom(room, this.user);
			}
		}

		await Promise.all([Team.unsetTeamIdOfRooms(this.user, team), Team.removeAllMembersFromTeam(team._id)]);

		if (teamRoom) {
			await removeRoomAbacAttributes(teamRoom, this.user);
		}

		await Team.deleteById(team._id);

		return API.v1.success();
	},
);

const roomResponseSchema = ajv.compile<{ room: IRoom }>({
	type: 'object',
	properties: {
		room: { type: 'object' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['room', 'success'],
	additionalProperties: false,
});

const roomsResponseSchema = ajv.compile<{ rooms: IRoom[] }>({
	type: 'object',
	properties: {
		rooms: { type: 'array', items: { type: 'object' } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['rooms', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'teams.addRooms',
	{
		summary: 'Add Rooms to a Team',
		tags: ['Teams'],
		description: `Add existing rooms to a team.

Permission required: \`move-room-to-team\`

Rooms moved into the team lose their ABAC attributes. Each removal is recorded in the ABAC audit log as an \`abac.object.attributes.removed\` event for the room, with \`reason\` \`api\` and \`change\` \`all-deleted\`. If a room has attributes, you also need the \`abac-management\` and \`manage-abac-admin-rooms\` permissions or \`edit-room-abac-attributes\` in that room. Otherwise the request fails with \`error-abac-not-authorized-to-modify-room\` before anything changes.
If you are not a member of a private room in \`rooms\`, the request fails with \`invalid-room\` and no room is moved, even with administrator permissions.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Moving a room into a team removes its ABAC attributes. |`,
		examples: {
			body: {
				Example: {
					value: {
						teamId: '607e0d9b49d493189836bfac',
						rooms: ['8Z7eRsibvD5AANfmK'],
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							rooms: [
								{
									_id: 'JKa7R9zu2DinBhBN9',
									fname: 'Livestream',
									customFields: {},
									description: '',
									broadcast: false,
									encrypted: false,
									federated: false,
									name: 'Livestream',
									t: 'c',
									msgs: 15,
									usersCount: 3,
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
									},
									ts: '2023-02-22T17:15:26.989Z',
									ro: false,
									default: false,
									sysMes: true,
									_updatedAt: '2023-09-26T01:05:39.641Z',
									lm: '2023-09-14T12:06:00.594Z',
									lastMessage: {
										_id: 'rtf5JoPLQup3X7Aof',
										t: 'videoconf',
										msg: '',
										groupable: false,
										blocks: [
											{
												type: 'video_conf',
												blockId: '6502f728a2f73c7460df6f71',
												callId: '6502f728a2f73c7460df6f71',
												appId: 'videoconf-core',
											},
										],
										ts: '2023-09-14T12:06:00.594Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'test.test',
											name: 'test test',
										},
										rid: 'JKa7R9zu2DinBhBN9',
										_updatedAt: '2023-09-14T12:06:00.685Z',
										urls: [],
										mentions: [],
										channels: [],
									},
									teamId: '63f3efc4b000b6b6d86704b2',
								},
							],
							success: true,
						},
					},
				},
				400: {
					'Room not accessible': {
						value: {
							success: false,
							error: 'invalid-room',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isTeamsAddRoomsProps,
		response: {
			200: roomsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const team = await getTeamByIdOrName(this.bodyParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasPermissionAsync(this.user, 'move-room-to-team', team.roomId))) {
			return API.v1.forbidden('User does not have the permissions required for this action');
		}

		const { rooms } = this.bodyParams;

		const validRooms = await Team.addRooms(this.userId, rooms, team._id);

		return API.v1.success({ rooms: validRooms });
	},
);

API.v1.post(
	'teams.removeRoom',
	{
		summary: 'Remove Room from the Team',
		tags: ['Teams'],
		description: `Removes a room from a team. 

Permissions required: \`remove-team-channel\`, \`view-all-team-channels\``,
		examples: {
			body: {
				Example: {
					value: {
						teamId: '63f3efc4b000b6b6d86704b2',
						roomId: 'JKa7R9zu2DinBhBN9',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							room: {
								_id: 'JKa7R9zu2DinBhBN9',
								fname: 'Livestream',
								customFields: {},
								description: '',
								broadcast: false,
								encrypted: false,
								federated: false,
								name: 'Livestream',
								t: 'c',
								msgs: 15,
								usersCount: 3,
								u: {
									_id: 'rbAXPnMktTFbNpwtJ',
									username: 'roxie',
								},
								ts: '2023-02-22T17:15:26.989Z',
								ro: false,
								default: false,
								sysMes: true,
								_updatedAt: '2023-09-29T05:51:47.779Z',
								lm: '2023-09-14T12:06:00.594Z',
								lastMessage: {
									_id: 'rtf5JoPLQup3X7Aof',
									t: 'videoconf',
									msg: '',
									groupable: false,
									blocks: [
										{
											type: 'video_conf',
											blockId: '6502f728a2f73c7460df6f71',
											callId: '6502f728a2f73c7460df6f71',
											appId: 'videoconf-core',
										},
									],
									ts: '2023-09-14T12:06:00.594Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'test.test',
										name: 'test test',
									},
									rid: 'JKa7R9zu2DinBhBN9',
									_updatedAt: '2023-09-14T12:06:00.685Z',
									urls: [],
									mentions: [],
									channels: [],
								},
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isTeamsRemoveRoomProps,
		response: {
			200: roomResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const team = await getTeamByIdOrName(this.bodyParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasPermissionAsync(this.user, 'remove-team-channel', team.roomId))) {
			return API.v1.forbidden();
		}

		const canRemoveAny = !!(await hasPermissionAsync(this.user, 'view-all-team-channels', team.roomId));

		const { roomId } = this.bodyParams;

		const room = await Team.removeRoom(this.userId, roomId, team._id, canRemoveAny);

		return API.v1.success({ room });
	},
);

API.v1.post(
	'teams.updateRoom',
	{
		summary: 'Update Room in a Team',
		tags: ['Teams'],
		description: `Updates a room from a team. 

Permissions required: \`edit-team-channel\`, \`view-all-team-channels\``,
		examples: {
			body: {
				Example: {
					value: {
						roomId: 'JKa7R9zu2DinBhBN9',
						isDefault: true,
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							room: {
								_id: 'JKa7R9zu2DinBhBN9',
								fname: 'Livestream',
								customFields: {},
								description: '',
								broadcast: false,
								encrypted: false,
								federated: false,
								name: 'Livestream',
								t: 'c',
								msgs: 16,
								usersCount: 4,
								u: {
									_id: 'rbAXPnMktTFbNpwtJ',
									username: 'roxie',
								},
								ts: '2023-02-22T17:15:26.989Z',
								ro: false,
								default: false,
								sysMes: true,
								_updatedAt: '2023-09-29T06:00:18.859Z',
								lm: '2023-09-14T12:06:00.594Z',
								lastMessage: {
									_id: 'rtf5JoPLQup3X7Aof',
									t: 'videoconf',
									msg: '',
									groupable: false,
									blocks: [
										{
											type: 'video_conf',
											blockId: '6502f728a2f73c7460df6f71',
											callId: '6502f728a2f73c7460df6f71',
											appId: 'videoconf-core',
										},
									],
									ts: '2023-09-14T12:06:00.594Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'test.test',
										name: 'test test',
									},
									rid: 'JKa7R9zu2DinBhBN9',
									_updatedAt: '2023-09-14T12:06:00.685Z',
									urls: [],
									mentions: [],
									channels: [],
								},
								teamId: '63f3efc4b000b6b6d86704b2',
								teamDefault: true,
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		body: isTeamsUpdateRoomProps,
		response: {
			200: roomResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { roomId, isDefault } = this.bodyParams;

		const team = await Team.getOneByRoomId(roomId);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasPermissionAsync(this.user, 'edit-team-channel', team.roomId))) {
			return API.v1.forbidden();
		}
		const canUpdateAny = !!(await hasPermissionAsync(this.user, 'view-all-team-channels', team.roomId));

		const room = await Team.updateRoom(this.userId, roomId, isDefault, canUpdateAny);

		return API.v1.success({ room });
	},
);

const paginatedRoomsResponseSchema = ajv.compile<{ rooms: IRoom[]; total: number; count: number; offset: number }>({
	type: 'object',
	properties: {
		rooms: { type: 'array', items: { type: 'object' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['rooms', 'total', 'count', 'offset', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'teams.listRooms',
	{
		summary: 'List Rooms of a Team',
		tags: ['Teams'],
		description: 'List all rooms in a team. Permissions required: `view-all-teams`, `view-all-team-channels`',
		examples: {
			query: {
				teamId: '63f3efc4b000b6b6d86704b2',
				teamName: 'livestream',
				type: 'autoJoin',
				count: 50,
				offset: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							rooms: [
								{
									_id: 'JKa7R9zu2DinBhBN9',
									fname: 'Livestream',
									customFields: {},
									description: '',
									broadcast: false,
									encrypted: false,
									federated: false,
									name: 'Livestream',
									t: 'c',
									msgs: 16,
									usersCount: 4,
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
									},
									ts: '2023-02-22T17:15:26.989Z',
									ro: false,
									default: false,
									sysMes: true,
									_updatedAt: '2023-09-29T06:02:30.250Z',
									lm: '2023-09-14T12:06:00.594Z',
									lastMessage: {
										_id: 'rtf5JoPLQup3X7Aof',
										t: 'videoconf',
										msg: '',
										groupable: false,
										blocks: [
											{
												type: 'video_conf',
												blockId: '6502f728a2f73c7460df6f71',
												callId: '6502f728a2f73c7460df6f71',
												appId: 'videoconf-core',
											},
										],
										ts: '2023-09-14T12:06:00.594Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'test.test',
											name: 'test test',
										},
										rid: 'JKa7R9zu2DinBhBN9',
										_updatedAt: '2023-09-14T12:06:00.685Z',
										urls: [],
										mentions: [],
										channels: [],
									},
									teamId: '63f3efc4b000b6b6d86704b2',
									teamDefault: true,
								},
							],
							total: 1,
							count: 1,
							offset: 0,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			filter: "Text used to filter the team's rooms by name.",
			sort: 'Accepted for compatibility; not used by this endpoint.',
			teamId: 'The team id.  It is required if the `teamName` is not provided.',
			teamName: 'The team name.  It is required if the `teamId` is not provided.',
			type: "The room's type (search filter).",
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isTeamsListRoomsProps,
		response: {
			200: paginatedRoomsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { filter, type } = this.queryParams;
		const { offset, count } = await getPaginationItems(this.queryParams);

		const team = await getTeamByIdOrName(this.queryParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		const allowPrivateTeam: boolean = await hasPermissionAsync(this.user, 'view-all-teams', team.roomId);

		const getAllRooms = await hasPermissionAsync(this.user, 'view-all-team-channels', team.roomId);

		const listFilter = {
			name: filter ?? undefined,
			isDefault: type === 'autoJoin',
			getAllRooms,
			allowPrivateTeam,
		};

		const { records, total } = await Team.listRooms(this.userId, team._id, listFilter, {
			offset,
			count,
		});

		return API.v1.success({
			rooms: records,
			total,
			count: records.length,
			offset,
		});
	},
);

API.v1.get(
	'teams.listRoomsOfUser',
	{
		summary: 'List User Rooms of a Team',
		tags: ['Teams'],
		description: `Lists only the team's rooms that a particular user has joined.

Permissions required: \`view-all-teams\`, \`view-all-team-channels\``,
		examples: {
			query: {
				teamName: 'livestream',
				teamId: '63f3efc4b000b6b6d86704b2',
				userId: 'rbAXrutTFbNprfn',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							rooms: [
								{
									_id: 'JKa7R9zu2DinBhBN9',
									fname: 'Livestream',
									customFields: {},
									description: '',
									broadcast: false,
									encrypted: false,
									federated: false,
									name: 'Livestream',
									t: 'c',
									msgs: 16,
									usersCount: 4,
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
									},
									ts: '2023-02-22T17:15:26.989Z',
									ro: false,
									default: false,
									sysMes: true,
									_updatedAt: '2023-09-29T06:02:30.250Z',
									lm: '2023-09-14T12:06:00.594Z',
									lastMessage: {
										_id: 'rtf5JoPLQup3X7Aof',
										t: 'videoconf',
										msg: '',
										groupable: false,
										blocks: [
											{
												type: 'video_conf',
												blockId: '6502f728a2f73c7460df6f71',
												callId: '6502f728a2f73c7460df6f71',
												appId: 'videoconf-core',
											},
										],
										ts: '2023-09-14T12:06:00.594Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'test.test',
											name: 'test test',
										},
										rid: 'JKa7R9zu2DinBhBN9',
										_updatedAt: '2023-09-14T12:06:00.685Z',
										urls: [],
										mentions: [],
										channels: [],
									},
									teamId: '63f3efc4b000b6b6d86704b2',
									teamDefault: true,
									isLastOwner: true,
								},
							],
							total: 1,
							count: 1,
							offset: 0,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			canUserDelete: 'Set to `true` to only list rooms the user is allowed to delete.',
			sort: 'Accepted for compatibility; not used by this endpoint.',
			teamName: 'The team name.  It is required if the `teamId` is not provided.',
			teamId: 'The team id.  It is required if the `teamName` is not provided.',
			userId: 'The user ID.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isTeamsListRoomsOfUserProps,
		response: {
			200: paginatedRoomsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);

		const team = await getTeamByIdOrName(this.queryParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		const allowPrivateTeam = await hasPermissionAsync(this.user, 'view-all-teams', team.roomId);

		const { userId, canUserDelete } = this.queryParams;

		if (!(this.userId === userId || (await hasPermissionAsync(this.user, 'view-all-team-channels', team.roomId)))) {
			return API.v1.forbidden();
		}

		const booleanCanUserDelete = canUserDelete === 'true';
		const { records, total } = await Team.listRoomsOfUser(this.userId, team._id, userId, allowPrivateTeam, booleanCanUserDelete, {
			offset,
			count,
		});

		return API.v1.success({
			rooms: records,
			total,
			count: records.length,
			offset: 0,
		});
	},
);

const getTeamByIdOrNameOrParentRoom = async (
	params: { teamId: string } | { teamName: string } | { roomId: string },
): Promise<Pick<ITeam, 'type' | 'roomId' | '_id'> | null> => {
	if ('teamId' in params && params.teamId) {
		return Team.getOneById<ITeam>(params.teamId, { projection: { type: 1, roomId: 1 } });
	}
	if ('teamName' in params && params.teamName) {
		return Team.getOneByName(params.teamName, { projection: { type: 1, roomId: 1 } });
	}
	if ('roomId' in params && params.roomId) {
		return Team.getOneByRoomId(params.roomId, { projection: { type: 1, roomId: 1 } });
	}
	return null;
};

// This should accept a teamId, filter (search by name on rooms collection) and sort/pagination
// should return a list of rooms/discussions from the team. the discussions will only be returned from the main room
API.v1.get(
	'teams.listChildren',
	{
		summary: 'List Rooms and Discussions of a Team',
		tags: ['Teams'],
		description: `Lists a particular team's public rooms, discussions, and the rooms (public/private) a user is part of from the team's main room.
Currently, this endpoint returns the discussions from the parent team rooms only; discussions from sub-channels are not returned.`,
		examples: {
			query: {
				teamName: 'livestream',
				teamId: '63f3efc4b000b6b6d86704b2',
				offset: 50,
				count: 50,
				roomId: '66c82d78237405fc05fc1eef',
			},
			response: {
				200: {
					Success: {
						value: {
							total: 2,
							data: [
								{
									_id: '66c82d78237405fc05fc1eef',
									fname: 'test-team',
									_updatedAt: '2024-09-20T12:27:38.725Z',
									topic: '',
									broadcast: false,
									encrypted: false,
									name: 'test-team',
									t: 'c',
									msgs: 3,
									usersCount: 1,
									u: {
										_id: 'C38WSSzrGd2NCjzqJ',
										username: 'test.cat',
										name: 'test.cat',
									},
									ts: '2024-08-23T06:34:32.413Z',
									ro: false,
									default: false,
									sysMes: true,
									teamId: '66c82d78237405fc05fc1ef1',
									teamMain: true,
									lastMessage: {
										_id: 'ZaeoxcCsHLutRkh9m',
										rid: '66c82d78237405fc05fc1eef',
										msg: 'testing',
										ts: '2024-09-20T12:27:38.634Z',
										u: {
											_id: 'C38WSSzrGd2NCjzqJ',
											username: 'test.cat',
											name: 'test.cat',
										},
										_updatedAt: '2024-09-20T12:27:38.686Z',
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
									lm: '2024-09-20T12:27:38.634Z',
								},
								{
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
							],
							offset: 0,
							count: 50,
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: `must have required property 'teamId'
 must have required property 'teamName'
 must have required property 'roomId'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			teamName: 'The team name.  It is required if the `teamId` is not provided.',
			teamId: 'The team id.  It is required if the `teamName` is not provided.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			filter: 'Filter the results using the text you want to find.',
			type: "You can choose the type of rooms you want in the response. Enter the value as `channels` or `discussions`. If you don't enter any value, both types are returned.",
			roomId: 'The room ID. This parameter is required if you have not provided the `teamId` or the `teamName`.',
		},
		authRequired: true,
		query: isTeamsListChildrenProps,
		response: {
			200: ajv.compile<{ data: IRoom[]; total: number; offset: number; count: number }>({
				type: 'object',
				properties: {
					data: { type: 'array', items: { type: 'object' } },
					...paginatedResponseProperties,
					success: { type: 'boolean', enum: [true] },
				},
				required: ['data', 'total', 'offset', 'count', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();
		const { filter, type } = this.queryParams;

		const team = await getTeamByIdOrNameOrParentRoom(this.queryParams);
		if (!team) {
			return API.v1.notFound();
		}

		const result = await Team.listChildren(this.userId, team, filter, type, sort, offset, count);

		return API.v1.success({ data: result.data, total: result.total, offset, count });
	},
);

API.v1.get(
	'teams.members',
	{
		summary: 'List Team Members',
		tags: ['Teams'],
		description: 'List all members of a team. Permission required: `view-all-teams`',
		examples: {
			query: {
				teamName: 'livestream',
				teamId: '63f3efc4b000b6b6d86704b2',
				name: 'test',
				username: 'test.user',
				status: '["online", "away", "busy"]',
			},
			response: {
				200: {
					Success: {
						value: {
							members: [
								{
									user: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
										status: 'offline',
										settings: {
											preferences: {
												themeAppearence: 'light',
											},
											profile: {},
										},
									},
									roles: ['owner'],
									createdBy: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'test.test',
									},
									createdAt: '2023-02-20T22:10:12.740Z',
								},
								{
									user: {
										_id: '5fRTXMt7DMJbpPJfh',
										username: 'test.test',
										name: 'Testtest',
										status: 'offline',
										settings: {
											profile: {},
										},
									},
									createdBy: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'test.test',
									},
									createdAt: '2023-07-11T00:23:01.346Z',
								},
							],
							total: 2,
							count: 2,
							offset: 0,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			sort: 'Accepted for compatibility; not used by this endpoint.',
			teamName: 'The team name.  It is required if the `teamId` is not provided.',
			teamId: 'The team id.  It is required if the `teamName` is not provided.',
			name: "Search filter for the user's name",
			username: "Search filter for the user's username",
			status: "Search filter for the user's status",
		},
		authRequired: true,
		query: isTeamsMembersProps,
		response: {
			200: ajv.compile<{ members: ITeamMemberInfo[]; total: number; count: number; offset: number }>({
				type: 'object',
				properties: {
					members: { type: 'array', items: { type: 'object' } },
					...paginatedResponseProperties,
					success: { type: 'boolean', enum: [true] },
				},
				required: ['members', 'total', 'count', 'offset', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);

		const { status, username, name } = this.queryParams;

		const team = await getTeamByIdOrName(this.queryParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		const canSeeAllMembers = await hasPermissionAsync(this.user, 'view-all-teams', team.roomId);

		const hidden = await getUsersHiddenFrom(this.userId);

		const query: Record<string, unknown> = {};
		if (username) {
			query.username = new RegExp(escapeRegExp(username), 'i');
		}
		if (name) {
			query.name = new RegExp(escapeRegExp(name), 'i');
		}
		if (status) {
			Object.assign(query, effectiveStatusFilter(status as UserStatus[], hidden));
		}

		const { records, total } = await Team.members(this.userId, team._id, canSeeAllMembers, { offset, count }, query);

		return API.v1.success({
			members: redactHiddenMembers(records, hidden),
			total,
			count: records.length,
			offset,
		});
	},
);

API.v1.post(
	'teams.addMembers',
	{
		summary: 'Add Members to the Team',
		tags: ['Teams'],
		description: `Add members to a team.

Permissions required: \`add-team-member\` or \`edit-team-member\`

### Changelog
| Version | Description |
| ------- | ----------- | 
| 9.0.0   | Assigning roles now requires the matching permission: \`set-owner\`, \`set-moderator\` or \`set-leader\` for those roles, and \`access-permissions\` for any other role except \`member\`. |`,
		examples: {
			body: {
				Example: {
					value: {
						teamId: '63f3efc4b000b6b6d86704b2',
						members: [
							{
								userId: 'rYhzFRd2QZjNwAAXX',
								roles: ['member'],
							},
						],
					},
				},
			},
			response: {
				400: {
					'Invalid Params': {
						value: {
							success: false,
							error: `must have required property 'members'
 must have required property 'teamName'
 must match exactly one schema in oneOf`,
							errorType: 'error-invalid-params',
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
			},
		},
		authRequired: true,
		body: isTeamsAddMembersProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { bodyParams } = this;
		const { members } = bodyParams;

		const team = await getTeamByIdOrName(this.bodyParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasAtLeastOnePermissionAsync(this.user, ['add-team-member', 'edit-team-member'], team.roomId))) {
			return API.v1.forbidden();
		}

		const requestedRoles = members.flatMap(({ roles }) => roles ?? []);
		if (!(await canChangeTeamRoles(this.user, team.roomId, requestedRoles))) {
			return API.v1.forbidden();
		}

		await Team.addMembers(this.userId, team._id, members);

		return API.v1.success();
	},
);

API.v1.post(
	'teams.updateMember',
	{
		summary: 'Update Team Member Info',
		tags: ['Teams'],
		description: `Updates a team member's roles. 

Permission required: \`edit-team-member\`


### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Assigning roles now requires the matching permission: \`set-owner\`, \`set-moderator\` or \`set-leader\` for those roles, and \`access-permissions\` for any other role except \`member\`. |`,
		examples: {
			body: {
				Example: {
					value: {
						teamId: '63f3efc4b000b6b6d86704b2',
						member: {
							userId: 'rYhzFRd2QZjNwAAXX',
							roles: ['owner', 'leader'],
						},
					},
				},
			},
			response: {
				400: {
					'Invalid Params': {
						value: {
							success: false,
							error: `must have required property 'member'
 must have required property 'teamName'
 must match exactly one schema in oneOf`,
							errorType: 'error-invalid-params',
						},
					},
					'Invalid Team Id': {
						value: {
							success: false,
							error: 'team-does-not-exist',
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
			},
		},
		authRequired: true,
		body: isTeamsUpdateMemberProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { bodyParams } = this;
		const { member } = bodyParams;

		const team = await getTeamByIdOrName(this.bodyParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasAtLeastOnePermissionAsync(this.user, ['edit-team-member'], team.roomId))) {
			return API.v1.forbidden();
		}

		const subscription = await Subscriptions.findOneByRoomIdAndUserId(team.roomId, member.userId, { projection: { roles: 1 } });
		const changedRoles = new Set(subscription?.roles).symmetricDifference(new Set(member.roles));
		if (!(await canChangeTeamRoles(this.user, team.roomId, changedRoles))) {
			return API.v1.forbidden();
		}

		await Team.updateMember(team._id, member);

		return API.v1.success();
	},
);

API.v1.post(
	'teams.removeMember',
	{
		summary: 'Remove Member from Team',
		tags: ['Teams'],
		description: `Removes a member from a team. 

Permission required: \`edit-team-member\``,
		examples: {
			body: {
				Example: {
					value: {
						teamId: '63f3efc4b000b6b6d86704b2',
						userId: 'rYhzFRd2QZjNwAAXX',
						rooms: ['JKa7R9zu2DinBhBN9'],
					},
				},
			},
		},
		authRequired: true,
		body: isTeamsRemoveMemberProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { bodyParams } = this;
		const { userId, rooms } = bodyParams;

		const team = await getTeamByIdOrName(this.bodyParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasAtLeastOnePermissionAsync(this.user, ['edit-team-member'], team.roomId))) {
			return API.v1.forbidden();
		}

		const user = await Users.findOneActiveById(userId, {});
		if (!user) {
			return API.v1.failure('invalid-user');
		}

		if (!(await Team.removeMembers(this.userId, team._id, [{ userId }]))) {
			return API.v1.failure('could-not-remove-member');
		}

		if (rooms?.length) {
			const roomsFromTeam: string[] = await Team.getMatchingTeamRooms(team._id, rooms);

			await Promise.all(
				roomsFromTeam.map((rid) =>
					removeUserFromRoom(rid, user, {
						byUser: this.user,
					}),
				),
			);
		}
		return API.v1.success();
	},
);

API.v1.post(
	'teams.leave',
	{
		summary: 'Leave a Team',
		tags: ['Teams'],
		description: 'Leave a team',
		examples: {
			body: {
				Example: {
					value: {
						teamName: 'team1',
						rooms: ['8dugqGhuRvCBLdZft'],
					},
				},
			},
		},
		authRequired: true,
		body: isTeamsLeaveProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { rooms = [] } = this.bodyParams;

		const team = await getTeamByIdOrName(this.bodyParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		await Team.removeMembers(this.userId, team._id, [
			{
				userId: this.userId,
			},
		]);

		if (rooms.length) {
			const roomsFromTeam: string[] = await Team.getMatchingTeamRooms(team._id, rooms);
			await Promise.all(roomsFromTeam.map((rid) => removeUserFromRoom(rid, this.user)));
		}

		return API.v1.success();
	},
);

API.v1.get(
	'teams.info',
	{
		summary: 'Get Team Info',
		tags: ['Teams'],
		description:
			"Gets a team's information. If the team is not public, the request sender must be a member of the team, or must have the `view-all-teams` permission.",
		examples: {
			query: {
				teamId: '63f3efc4b000b6b6d86704b2',
				teamName: 'livestream',
			},
			response: {
				200: {
					Success: {
						value: {
							teamInfo: {
								_id: '607e0d9b49d493189836bfac',
								name: 'Team1',
								type: 1,
								createdAt: '2021-04-19T23:09:15.106Z',
								createdBy: {
									_id: 'FL2fZL4ERhwA3gWiS',
									username: 'some.username',
								},
								_updatedAt: '2021-04-19T23:09:15.106Z',
								roomId: 'Dgh2xwJ3NFKWvKSqY',
							},
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			teamId: 'The team id.  It is required if the `teamName` is not provided.',
			teamName: 'The team name.  It is required if the `teamId` is not provided.',
		},
		authRequired: true,
		query: isTeamsInfoProps,
		response: {
			200: ajv.compile<{ teamInfo: ITeam }>({
				type: 'object',
				properties: {
					teamInfo: { type: 'object' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['teamInfo', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const teamInfo = await getTeamByIdOrName(this.queryParams);
		if (!teamInfo) {
			return API.v1.failure('Team not found');
		}

		const room = await Rooms.findOneById(teamInfo.roomId);

		if (!room) {
			return API.v1.failure('Room not found');
		}

		const canViewInfo = (await canAccessRoomAsync(room, { _id: this.userId })) || (await hasPermissionAsync(this.user, 'view-all-teams'));

		if (!canViewInfo) {
			return API.v1.forbidden();
		}

		return API.v1.success({ teamInfo });
	},
);

API.v1.post(
	'teams.delete',
	{
		summary: 'Delete a Team',
		tags: ['Teams'],
		description: `Removes a team. 

Permission required: \`delete-team\`

The deletion completes even if the team's main room no longer exists, for example after an interrupted deletion. In that case, the main room is skipped, the team is removed, and the team name becomes available again. You can retry an interrupted deletion with this endpoint.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Succeeds when the main room is missing. |
| 3.13.0  | Added |`,
		examples: {
			body: {
				Example: {
					value: {
						teamId: 'mLGZGywfmLGZGywf',
						roomsToRemove: ['8dugqGhuRvCBLdZft'],
					},
				},
			},
		},
		authRequired: true,
		body: isTeamsDeleteProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { roomsToRemove = [] } = this.bodyParams;

		const team = await getTeamByIdOrName(this.bodyParams);

		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasPermissionAsync(this.user, 'delete-team', team.roomId))) {
			return API.v1.forbidden();
		}

		await eraseTeam(this.user, team, roomsToRemove);

		return API.v1.success();
	},
);

API.v1.get(
	'teams.autocomplete',
	{
		summary: 'Autocomplete Team',
		tags: ['Teams'],
		description: 'List the teams whose names match a given pattern.',
		examples: {
			query: {
				name: 'team',
			},
			response: {
				200: {
					Success: {
						value: {
							teams: [
								{
									_id: 'Dgh2xwJ3NFKWvKSqY',
									name: 'team1',
									fname: 'team1',
									t: 'p',
									teamId: '607e0d9b49d493189836bfac',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			name: 'The pattern (search filter for team names).',
		},
		authRequired: true,
		query: isTeamsAutocompleteProps,
		response: {
			200: ajv.compile<{ teams: ITeamAutocompleteResult[] }>({
				type: 'object',
				properties: {
					teams: { type: 'array', items: { type: 'object' } },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['teams', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { name } = this.queryParams;

		const teams = await Team.autocomplete(this.userId, name);

		return API.v1.success({ teams });
	},
);

API.v1.post(
	'teams.update',
	{
		summary: 'Update a Team',
		tags: ['Teams'],
		description: `Updates an existing team (name and type). 

Permission required: \`edit-team\`

While ABAC is enabled, an ABAC-managed private team cannot be made public. The request fails with \`error-action-not-allowed\` and no change is applied, including a name change sent in the same request. While ABAC is disabled, making the team public removes the team room's ABAC attributes. In that case, you also need the \`abac-management\` and \`manage-abac-admin-rooms\` permissions or \`edit-room-abac-attributes\` in the team room.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Refused making an ABAC-managed team public while ABAC is enabled, with \`error-action-not-allowed\`. Making a team public while ABAC is disabled removes its ABAC attributes. |`,
		examples: {
			body: {
				Example: {
					value: {
						teamId: 'ByehQjC44FwMeiLbX',
						data: {
							name: 'newTeamName',
							type: 1,
						},
					},
				},
			},
			response: {
				400: {
					'ABAC-managed team cannot be made public': {
						value: {
							success: false,
							error: 'Changing an ABAC managed private room to public is not allowed [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isTeamsUpdateProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { data } = this.bodyParams;

		const team = await getTeamByIdOrName(this.bodyParams);
		if (!team) {
			return API.v1.failure('team-does-not-exist');
		}

		if (!(await hasPermissionAsync(this.user, 'edit-team', team.roomId))) {
			return API.v1.forbidden();
		}

		await Team.update(this.userId, team._id, data);

		return API.v1.success();
	},
);

export type TeamsEndpoints = ExtractRoutesFromAPI<typeof teamsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends TeamsEndpoints {}
}
