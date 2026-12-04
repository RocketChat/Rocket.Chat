import type { IRoom, ISubscription, IUser } from '@rocket.chat/core-typings';
import { Rooms, Subscriptions, Users } from '@rocket.chat/models';
import type { DeleteOptions } from 'mongodb';

export async function addSubscription(room: IRoom, user: IUser, extraData?: Partial<ISubscription>) {
	const result = await Subscriptions.createWithRoomAndUser(room, user, extraData);
	await Rooms.incUsersCountById(room._id, 1);
	if (!['d', 'l'].includes(room.t)) {
		await Users.addRoomByUserId(user._id, room._id);
	}

	return result;
}

export async function removeSubscription(rid: IRoom['_id'], uid: IUser['_id']) {
	const deletedSubscription = await Subscriptions.removeByRoomIdAndUserId(rid, uid);
	if (deletedSubscription) {
		await Rooms.incUsersCountById(rid, -1);
	}
	await Users.removeRoomByUserId(uid, rid);

	return deletedSubscription;
}

export async function removeRoomSubscriptions(rid: IRoom['_id'], options?: DeleteOptions & { onTrash: (doc: ISubscription) => void }) {
	const result = await Subscriptions.removeByRoomId(rid, options);
	if (result.deletedCount) {
		await Rooms.incUsersCountByIds([rid], -result.deletedCount, { session: options?.session });
	}
	await Users.removeRoomByRoomId(rid, { session: options?.session });

	return result;
}
