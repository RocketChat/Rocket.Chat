import { Room } from '@rocket.chat/core-services';
import type { IRoom, ITeam } from '@rocket.chat/core-typings';
import { Rooms } from '@rocket.chat/models';

/**
 * Finds which of the given rooms belong to the team, for a user about to leave both.
 * Throws when any of them refuses to let users leave, so that it can be known before the user is out of the team.
 */
export const getTeamRoomsToLeave = async (teamId: ITeam['_id'], rids?: IRoom['_id'][] | null): Promise<IRoom['_id'][]> => {
	if (!rids?.length) {
		return [];
	}

	const rooms = await Rooms.findByTeamIdAndRoomsId(teamId, rids).toArray();
	await Promise.all(rooms.map((room) => Room.beforeLeave(room)));

	return rooms.map(({ _id }) => _id);
};
