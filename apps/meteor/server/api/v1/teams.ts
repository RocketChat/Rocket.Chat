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
	isTeamsListAllProps,
	isTeamsListProps,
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
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { API } from '../api';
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
			authRequired: true,
			summary: 'List the teams you belong to',
			description:
				'Gets the teams the authenticated user is a member of, one page at a time. Each team includes its number of rooms and members.',
			query: isTeamsListProps,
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
			authRequired: true,
			summary: 'List all teams in the workspace',
			description:
				'Gets every team in the workspace, one page at a time. Each team includes its number of rooms and members. Requires the view-all-teams permission.',
			permissionsRequired: ['view-all-teams'],
			query: isTeamsListAllProps,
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
		authRequired: true,
		summary: 'List the rooms of a team',
		description:
			'Gets the rooms of a team, one page at a time, without the team main room. Identify the team by teamId or teamName. With the view-all-team-channels permission you get every room. Otherwise you get the public rooms and the private rooms you are in. For a private team you must be a member or have the view-all-teams permission.',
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
		const { sort } = await this.parseJsonQuery();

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

		const { records, total } = await Team.listRooms(this.userId, team._id, listFilter, { offset, count }, { sort });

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
		authRequired: true,
		summary: 'List the team rooms a user is in',
		description:
			"Gets the public and private rooms of a team that a user is subscribed to, one page at a time. Identify the team by teamId or teamName. You can ask for your own rooms, or for another user's rooms if you have the view-all-team-channels permission in the team. For a private team you must be a member or have the view-all-teams permission.",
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
		const { sort } = await this.parseJsonQuery();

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
		const { records, total } = await Team.listRoomsOfUser(
			this.userId,
			team._id,
			userId,
			allowPrivateTeam,
			booleanCanUserDelete,
			{ offset, count },
			{ sort },
		);

		return API.v1.success({
			rooms: records,
			total,
			count: records.length,
			offset,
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
		authRequired: true,
		summary: 'List the rooms and discussions of a team',
		description:
			'Gets the rooms and discussions of a team that you can see: public rooms, rooms you are in, and discussions of the team main room. Identify the team by teamId, teamName, or the roomId of its main room. You must be a member of the team. Results come one page at a time, oldest first unless you set sort.',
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
		authRequired: true,
		summary: 'List the members of a team',
		description:
			'Gets the active members of a team with their roles, one page at a time. Identify the team by teamId or teamName. If you are not a member and do not have the view-all-teams permission, the list is empty. A member whose status is hidden from you shows as offline.',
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
		const { sort } = await this.parseJsonQuery();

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

		const { records, total } = await Team.members(this.userId, team._id, canSeeAllMembers, { offset, count }, query, { sort });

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
		authRequired: true,
		summary: 'Get a team',
		description:
			'Gets the details of one team. Identify the team by teamId or teamName. You must have access to the team main room or have the view-all-teams permission.',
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
		authRequired: true,
		summary: 'Find teams by the start of their name',
		description:
			'Gets up to 10 teams whose name or display name starts with the given text, ignoring case. It returns only public teams and teams you are in, sorted by name.',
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
