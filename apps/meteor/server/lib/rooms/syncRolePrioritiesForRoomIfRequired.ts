import type { IRoom } from '@rocket.chat/core-typings';
import { Subscriptions, Users, Rooms } from '@rocket.chat/models';

import { calculateRoomRolePriorityFromRoles } from '../../../lib/roles/calculateRoomRolePriorityFromRoles';

const READ_BATCH_SIZE = 1000;

const SYNC_VERSION = 2;

export const syncRolePrioritiesForRoomIfRequired = async (rid: IRoom['_id']) => {
	const priorities = new Map<string, number>();

	if (await Rooms.hasCreatedRolePrioritiesForRoom(rid, SYNC_VERSION)) {
		return;
	}

	const cursor = Subscriptions.find(
		{ rid, roles: { $exists: true } },
		{
			projection: { 'rid': 1, 'roles': 1, 'u._id': 1 },
			sort: { _id: 1 },
		},
	).batchSize(READ_BATCH_SIZE);

	for await (const sub of cursor) {
		if (!sub.roles?.length) {
			continue;
		}

		priorities.set(sub.u._id, calculateRoomRolePriorityFromRoles(sub.roles));
	}

	await Users.assignRoomRolePrioritiesByUserIdPriorityMap(Object.fromEntries(priorities), rid);

	await Rooms.markRolePrioritesCreatedForRoom(rid, SYNC_VERSION);
};
