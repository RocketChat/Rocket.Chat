import { Room } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Rooms, Users } from '@rocket.chat/models';

import type Bridge from '.';

export async function registerLocalUser(
	bridge: Pick<Bridge, 'loggedInUsers' | 'log' | 'sendCommand'>,
	localUser: Pick<IUser, '_id' | 'username'> | undefined,
	event: 'handleOnCreateUser' | 'handleOnLogin',
) {
	if (!localUser?.username) {
		return bridge.log(localUser ? `Invalid ${event} call (Missing username)` : `Invalid ${event} call`);
	}
	if (bridge.loggedInUsers.includes(localUser._id)) {
		return bridge.log(`Duplicate ${event} call`);
	}
	bridge.loggedInUsers.push(localUser._id);

	const nick = `${localUser.username}-rkt`;
	const user = await Users.findOneAndUpdate(
		{ _id: localUser._id },
		{
			$set: { 'profile.irc.fromIRC': false, 'profile.irc.username': nick, 'profile.irc.nick': nick, 'profile.irc.hostname': 'rocket.chat' },
		},
		{ returnDocument: 'after' },
	);
	if (!user) {
		return bridge.log('Could not find user after updating their IRC profile');
	}

	bridge.sendCommand('registerUser', user);
	const rids = await Room.getUserRoomIds(user._id);
	for await (const room of Rooms.findByIds(rids)) {
		if (event === 'handleOnLogin' && room.t === 'd') {
			continue;
		}
		bridge.sendCommand('joinedChannel', { room, user });
	}
}
