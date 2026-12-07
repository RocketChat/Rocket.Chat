import { Users, Rooms } from '@rocket.chat/models';

import type Bridge from '..';
import { removeUserFromRoom } from '../../../../lib/rooms/removeUserFromRoom';

export default async function handleLeftChannel(this: Bridge, args: { nick: string; roomName: string }) {
	const user = await Users.findOne({
		'profile.irc.nick': args.nick,
	});

	if (!user) {
		throw new Error(`Could not find a user with nick ${args.nick}`);
	}

	const room = await Rooms.findOneByName(args.roomName);

	if (!room) {
		throw new Error(`Could not find a room with name ${args.roomName}`);
	}

	this.log(`${user.username} left room ${room.name}`);
	await removeUserFromRoom(room._id, user);
}
