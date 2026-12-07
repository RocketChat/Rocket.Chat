import { Room } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Rooms, Users } from '@rocket.chat/models';

import type Bridge from '..';

export default async function handleOnCreateUser(this: Bridge, newUser: Pick<IUser, '_id' | 'username'>) {
	if (!newUser) {
		return this.log('Invalid handleOnCreateUser call');
	}
	if (!newUser.username) {
		return this.log('Invalid handleOnCreateUser call (Missing username)');
	}
	if (this.loggedInUsers.indexOf(newUser._id) !== -1) {
		return this.log('Duplicate handleOnCreateUser call');
	}

	this.loggedInUsers.push(newUser._id);

	await Users.updateOne(
		{ _id: newUser._id },
		{
			$set: {
				'profile.irc.fromIRC': false,
				'profile.irc.username': `${newUser.username}-rkt`,
				'profile.irc.nick': `${newUser.username}-rkt`,
				'profile.irc.hostname': 'rocket.chat',
			},
		},
	);

	const user = await Users.findOne({
		_id: newUser._id,
	});

	if (!user) {
		return this.log('Could not find user after updating their IRC profile');
	}

	this.sendCommand('registerUser', user);

	const rids = await Room.getUserRoomIds(user._id);
	for await (const room of Rooms.findByIds(rids)) {
		this.sendCommand('joinedChannel', { room, user });
	}
}
