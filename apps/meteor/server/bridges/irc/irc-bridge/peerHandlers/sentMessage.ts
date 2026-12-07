import type { IUser } from '@rocket.chat/core-typings';
import { Users, Rooms } from '@rocket.chat/models';

import { sendMessage } from '../../../../lib/messages/sendMessage';
import { createDirectRoom } from '../../../../lib/rooms/createDirectRoom';

const getDirectRoom = async (source: IUser, target: IUser) => {
	const uids = [source._id, target._id];
	const createdRoom = await createDirectRoom([source, target], {}, {});
	return (await Rooms.findOneDirectRoomContainingAllUserIDs(uids)) ?? createdRoom;
};

export default async function handleSentMessage(
	args: { nick: string; message: string } & ({ roomName: string } | { recipientNick: string }),
) {
	const user = await Users.findOne({
		'profile.irc.nick': args.nick,
	});

	if (!user) {
		throw new Error(`Could not find a user with nick ${args.nick}`);
	}

	let room;

	if ('roomName' in args) {
		room = await Rooms.findOneByName(args.roomName);
	} else {
		const recipientUser = await Users.findOne({
			'profile.irc.nick': args.recipientNick,
		});

		if (!recipientUser) {
			throw new Error(`Could not find a user with nick ${args.recipientNick}`);
		}

		room = await getDirectRoom(user, recipientUser);
	}

	const message = {
		msg: args.message,
		ts: new Date(),
	};

	await sendMessage(user, message, room);
}
