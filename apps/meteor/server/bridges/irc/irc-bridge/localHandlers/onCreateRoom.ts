import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { Subscriptions, Users } from '@rocket.chat/models';

import type Bridge from '..';
import type { IrcUser } from '../IrcUser';

export default async function handleOnCreateRoom(this: Bridge, _user: IUser, room: IRoom) {
	const uids = await Subscriptions.findByRoomId(room._id, { projection: { 'u._id': 1 } })
		.map(({ u }) => u._id)
		.toArray();
	for await (const user of Users.findByIds<IrcUser>(uids)) {
		if (user.profile?.irc?.fromIRC) {
			this.sendCommand('joinChannel', { room, user });
		} else {
			this.sendCommand('joinedChannel', { room, user });
		}
	}
}
