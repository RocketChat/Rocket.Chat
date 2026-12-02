import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { Roles, Subscriptions, Users } from '@rocket.chat/models';
import _ from 'underscore';

import { settings } from '../../settings';

export type RoomRoles = {
	rid: IRoom['_id'];
	u: {
		_id: string;
		username: string;
		name?: string;
	};
	roles: string[];
};

export async function getRoomRoles(rid: IRoom['_id']): Promise<RoomRoles[]> {
	const useRealName = settings.get('UI_Use_Real_Name') === true;

	const roles = await Roles.find({ scope: 'Subscriptions', description: { $exists: true, $ne: '' } }).toArray();
	const subscriptions = await Subscriptions.findByRoomIdAndRoles<RoomRoles>(rid, _.pluck(roles, '_id'), {
		sort: {
			'u.username': 1 as const,
		},
		projection: {
			rid: 1,
			u: 1,
			roles: 1,
		},
	}).toArray();

	if (!useRealName || !subscriptions.length) {
		return subscriptions;
	}

	const users = await Users.findByIds<Pick<IUser, '_id' | 'name'>>(
		subscriptions.map(({ u }) => u._id),
		{ projection: { name: 1 } },
	).toArray();
	const namesById = new Map(users.map(({ _id, name }) => [_id, name]));

	for (const subscription of subscriptions) {
		subscription.u.name = namesById.get(subscription.u._id);
	}

	return subscriptions;
}
