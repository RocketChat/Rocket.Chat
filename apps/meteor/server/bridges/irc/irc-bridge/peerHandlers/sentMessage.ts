import { Users, Rooms } from '@rocket.chat/models';

import { sendMessage } from '../../../../lib/messages/sendMessage';
import { createDirectRoom } from '../../../../lib/rooms/createDirectRoom';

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

		const created = await createDirectRoom([user, recipientUser], {}, {});
		room = (await Rooms.findOneById(created._id)) ?? created;
	}

	await sendMessage(user, { msg: args.message, ts: new Date() }, room);
}
