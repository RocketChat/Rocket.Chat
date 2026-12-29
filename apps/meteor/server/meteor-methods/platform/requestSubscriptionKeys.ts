import { api } from '@rocket.chat/core-services';
import { Subscriptions, Rooms } from '@rocket.chat/models';

import { notifyOnRoomChangedById } from '../../lib/notifyListener';

/** Puts the user in the queue the other members read to share the room keys. */
export const requestSubscriptionKeysMethod = async (userId: string): Promise<void> => {
	// Get all encrypted rooms that the user is subscribed to and has no E2E key yet
	const subscriptions = await Subscriptions.findByUserIdWithoutE2E(userId).toArray();
	const roomIds = subscriptions.map((subscription) => subscription.rid);

	// For all subscriptions without E2E key, get the rooms that have encryption enabled
	const query = {
		e2eKeyId: {
			$exists: true,
		},
		_id: {
			$in: roomIds,
		},
	};

	const rooms = await Rooms.find(query, { projection: { e2eKeyId: 1 } }).toArray();
	if (!rooms.length) {
		return;
	}

	const encryptedRoomIds = rooms.map(({ _id }) => _id);
	const { modifiedCount } = await Rooms.addUserIdToE2EEQueueByRoomIds(encryptedRoomIds, userId);
	if (modifiedCount) {
		// Another device can have accepted a key meanwhile. Left in the queue, the member would not share that key.
		const withoutKey = await Subscriptions.findByUserIdWithoutE2E(userId).toArray();
		const waiting = new Set(withoutKey.map(({ rid }) => rid));
		await Promise.all(
			encryptedRoomIds.filter((rid) => !waiting.has(rid)).map((rid) => Rooms.removeUsersFromE2EEQueueByRoomId(rid, [userId])),
		);
		void notifyOnRoomChangedById(encryptedRoomIds);
	}

	for (const room of rooms) {
		void api.broadcast('notify.e2e.keyRequest', room._id, room.e2eKeyId);
	}
};
