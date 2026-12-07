import { Room } from '@rocket.chat/core-services';
import { Rooms, Users } from '@rocket.chat/models';

import type Bridge from '..';
import type { ILoginAttempt } from '../../../../lib/auth/ILoginAttempt';

export default async function handleOnLogin(this: Bridge, login: ILoginAttempt) {
	if (!login.user) {
		return this.log('Invalid handleOnLogin call');
	}
	if (!login.user.username) {
		return this.log('Invalid handleOnLogin call (Missing username)');
	}
	if (this.loggedInUsers.indexOf(login.user._id) !== -1) {
		return this.log('Duplicate handleOnLogin call');
	}

	this.loggedInUsers.push(login.user._id);

	await Users.updateOne(
		{ _id: login.user._id },
		{
			$set: {
				'profile.irc.fromIRC': false,
				'profile.irc.username': `${login.user.username}-rkt`,
				'profile.irc.nick': `${login.user.username}-rkt`,
				'profile.irc.hostname': 'rocket.chat',
			},
		},
	);

	const user = await Users.findOne({
		_id: login.user._id,
	});

	if (!user) {
		return this.log('Could not find user after updating their IRC profile');
	}

	this.sendCommand('registerUser', user);
	const rids = await Room.getUserRoomIds(user._id);
	for await (const room of Rooms.findByIds(rids)) {
		if (room.t === 'd') {
			continue;
		}

		this.sendCommand('joinedChannel', { room, user });
	}
}
