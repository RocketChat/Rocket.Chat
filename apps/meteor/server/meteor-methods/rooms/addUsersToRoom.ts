import { api, ClientSafeError } from '@rocket.chat/core-services';
import { isBannedSubscription, isRoomNativeFederated, isRoomXMPPHostedMuc, type IRoom, type IUser } from '@rocket.chat/core-typings';
import { Subscriptions, Users, Rooms } from '@rocket.chat/models';
import { normalizeBareJid } from '@rocket.chat/tools';

import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { beforeAddUsersToRoom } from '../../lib/callbacks/beforeAddUserToRoom';
import { i18n } from '../../lib/i18n';
import { completeRoomAddition, prepareRoomAddition } from '../../lib/rooms/addUserToRoom';

export const sanitizeUsername = (username: string) => {
	const isFederatedUsername = username.includes('@') && username.includes(':');
	if (isFederatedUsername) {
		return username;
	}

	return username.replace(/(^@)|( @)/, '');
};

export const assertCanAddUsersToRoom = async (userId: string, room: IRoom): Promise<void> => {
	const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, userId, {
		projection: { _id: 1 },
	});
	const userInRoom = subscription != null;

	if (room.t === 'd' && !isRoomNativeFederated(room)) {
		throw new ClientSafeError('error-cant-invite-for-direct-room', "Can't invite user to direct rooms", {
			method: 'addUsersToRoom',
		});
	}

	// Can add to any room you're in, with permission, otherwise need specific room type permission
	let canAddUser = false;
	if (userInRoom && (await hasPermissionAsync(userId, 'add-user-to-joined-room', room._id))) {
		canAddUser = true;
	} else if (room.t === 'c' && (await hasPermissionAsync(userId, 'add-user-to-any-c-room'))) {
		canAddUser = true;
	} else if (room.t === 'p' && (await hasPermissionAsync(userId, 'add-user-to-any-p-room'))) {
		canAddUser = true;
	}

	// Adding wasn't allowed
	if (!canAddUser) {
		throw new ClientSafeError('error-not-allowed', 'Not allowed', {
			method: 'addUsersToRoom',
		});
	}
};

export const addUsersToRoomMethod = async (userId: string, data: { rid: string; users: string[] }, user?: IUser): Promise<boolean> => {
	if (!userId) {
		throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', {
			method: 'addUsersToRoom',
		});
	}

	if (typeof data.rid !== 'string') {
		throw new ClientSafeError('error-invalid-room', 'Invalid room', {
			method: 'addUsersToRoom',
		});
	}

	// Get user and room details
	const room = await Rooms.findOneById(data.rid);
	if (!room) {
		throw new ClientSafeError('error-invalid-room', 'Invalid room', {
			method: 'addUsersToRoom',
		});
	}

	await assertCanAddUsersToRoom(userId, room);

	// Missing the users to be added
	if (!Array.isArray(data.users)) {
		throw new ClientSafeError('error-invalid-arguments', 'Invalid arguments', {
			method: 'addUsersToRoom',
		});
	}

	// A typed JID names the user record of that XMPP account, however its domain was spelled
	const usernames = isRoomXMPPHostedMuc(room) ? data.users.map((username) => normalizeBareJid(username) ?? username) : data.users;

	await beforeAddUsersToRoom.run({ usernames, inviter: user }, room);

	// Every listed user is checked before anyone is added, so a refused request leaves the room unchanged
	const foundUsers = await Promise.all(
		usernames.map(async (username) => {
			const newUser = await Users.findOneByUsernameIgnoringCase(sanitizeUsername(username));
			if (!newUser) {
				throw new ClientSafeError('error-user-not-found', 'User not found', {
					method: 'addUsersToRoom',
				});
			}

			return newUser;
		}),
	);
	const newUsers = [...new Map(foundUsers.map((newUser) => [newUser._id, newUser])).values()];

	const subscriptions = await Subscriptions.findByRoomIdAndUserIds(
		data.rid,
		newUsers.map(({ _id }) => _id),
		{ projection: { 'u._id': 1, 'status': 1 } },
	).toArray();
	if (subscriptions.some((subscription) => isBannedSubscription(subscription))) {
		throw new ClientSafeError('error-user-is-banned', 'User is banned from this room', {
			method: 'addUsersToRoom',
		});
	}
	const subscribedUserIds = new Set(subscriptions.map(({ u }) => u._id));

	// The room's checks and before-add hooks (apps, guest limits, ABAC...) run for everyone before the first user is added
	const additions = await Promise.all(
		newUsers.filter(({ _id }) => !subscribedUserIds.has(_id)).map((newUser) => prepareRoomAddition(data.rid, newUser, user)),
	);
	await Promise.all(additions.filter((addition) => addition !== undefined).map((addition) => completeRoomAddition(addition)));

	for (const { _id, username } of newUsers) {
		if (!subscribedUserIds.has(_id) || !username) {
			continue;
		}
		void api.broadcast('notify.ephemeralMessage', userId, data.rid, {
			msg: i18n.t('Username_is_already_in_here', {
				interpolation: { escapeValue: false },
				username,
				lng: user?.language,
			}),
		});
	}

	return true;
};
