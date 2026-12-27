import type { IUser } from '@rocket.chat/core-typings';
import { isNotUndefined } from '@rocket.chat/core-typings';
import { Rooms, Subscriptions, Users } from '@rocket.chat/models';
import type { ClientSession } from 'mongodb';

import { notifyOnSubscriptionChangedByRoomId } from '../notifyListener';

type GroupDMMember = Pick<IUser, '_id' | 'username' | 'name'>;

const getFname = (members: GroupDMMember[]): string => members.map(({ name, username }) => name || username).join(', ');
const getName = (members: GroupDMMember[]): string => members.map(({ username }) => username).join(',');

async function getUsersWhoAreInTheSameGroupDMsAs(user: GroupDMMember) {
	// add all users to single array so we can fetch details from them all at once
	if ((await Rooms.countGroupDMsByUids([user._id])) === 0) {
		return;
	}

	const userIds = new Set<string>();
	const users = new Map<string, GroupDMMember>();

	const rooms = Rooms.findGroupDMsByUids([user._id], { projection: { uids: 1 } });
	await rooms.forEach((room) => {
		if (!room.uids) {
			return;
		}

		room.uids.forEach((uid) => uid !== user._id && userIds.add(uid));
	});

	(await Users.findByIds([...userIds], { projection: { username: 1, name: 1 } }).toArray()).forEach((user) => users.set(user._id, user));

	return users;
}

function sortUsersAlphabetically(u1: GroupDMMember, u2: GroupDMMember): number {
	// oxlint-disable-next-line @typescript-eslint/no-non-null-assertion
	return (u1.name! || u1.username!).localeCompare(u2.name! || u2.username!);
}

async function updateRoomSubscriptionNames(
	rooms: { _id: string; uids?: string[] }[],
	users: Map<string, GroupDMMember>,
	session?: ClientSession,
): Promise<void> {
	const getMembers = (uids: string[]) => uids.map((uid) => users.get(uid)).filter(isNotUndefined);

	// loop rooms to update the subscriptions from them all
	for (const room of rooms) {
		if (!room.uids) {
			continue;
		}

		const members = getMembers(room.uids);
		if (members.length <= 2) {
			continue;
		}

		const sortedMembers = members.sort(sortUsersAlphabetically);

		const subs = Subscriptions.findByRoomId(room._id, { projection: { '_id': 1, 'u._id': 1 }, session });
		for await (const sub of subs) {
			const otherMembers = sortedMembers.filter(({ _id }) => _id !== sub.u._id);
			const updateNameRespose = await Subscriptions.updateNameAndFnameById(sub._id, getName(otherMembers), getFname(otherMembers), {
				session,
			});
			if (updateNameRespose.modifiedCount) {
				void notifyOnSubscriptionChangedByRoomId(room._id);
			}
		}
	}
}

export const updateGroupDMsName = async (
	userThatChangedName: GroupDMMember,
	options?: {
		session?: ClientSession;
	},
): Promise<void> => {
	if (!userThatChangedName.username) {
		return;
	}

	const users = await getUsersWhoAreInTheSameGroupDMsAs(userThatChangedName);
	if (!users) {
		return;
	}

	users.set(userThatChangedName._id, userThatChangedName);

	const { session } = options || {};

	const rooms = await Rooms.findGroupDMsByUids([userThatChangedName._id], { projection: { uids: 1 }, session }).toArray();
	await updateRoomSubscriptionNames(rooms, users, session);
};

export const updateGroupDMsNameByRoomIds = async (
	roomIds: string[],
	options?: {
		session?: ClientSession;
	},
): Promise<void> => {
	if (roomIds.length === 0) {
		return;
	}

	const { session } = options || {};

	const rooms = await Rooms.findByIds(roomIds, { projection: { uids: 1 }, session }).toArray();
	const userIds = new Set<string>();
	for (const room of rooms) {
		room.uids?.forEach((uid) => userIds.add(uid));
	}

	if (userIds.size === 0) {
		return;
	}

	const users = new Map<string, GroupDMMember>();
	(await Users.findByIds([...userIds], { projection: { username: 1, name: 1 }, session }).toArray()).forEach((user) =>
		users.set(user._id, user),
	);

	await updateRoomSubscriptionNames(rooms, users, session);
};
