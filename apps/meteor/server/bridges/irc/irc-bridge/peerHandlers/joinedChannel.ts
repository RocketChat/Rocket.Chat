import { Users, Rooms } from '@rocket.chat/models';

import type Bridge from '..';
import { addUserToRoom } from '../../../../lib/rooms/addUserToRoom';
import { createRoom } from '../../../../lib/rooms/createRoom';

export default async function handleJoinedChannel(this: Bridge, args: { nick: string; roomName: string }) {
	const user = await Users.findOne({
		'profile.irc.nick': args.nick,
	});

	if (!user) {
		throw new Error(`Could not find a user with nick ${args.nick}`);
	}

	const room = await Rooms.findOneByName(args.roomName);

	if (!room) {
		await createRoom('c', args.roomName, user, []);

		this.log(`${user.username} created room ${args.roomName}`);
	} else {
		await addUserToRoom(room._id, user);

		this.log(`${user.username} joined room ${room.name}`);
	}
}
