import { Subscriptions, Users } from '@rocket.chat/models';

export default async function handleOnCreateRoom(user, room) {
	const uids = await Subscriptions.findByRoomId(room._id, { projection: { 'u._id': 1 } })
		.map(({ u }) => u._id)
		.toArray();
	for await (const user of Users.findByIds(uids)) {
		if (user.profile?.irc?.fromIRC) {
			this.sendCommand('joinChannel', { room, user });
		} else {
			this.sendCommand('joinedChannel', { room, user });
		}
	}
}
