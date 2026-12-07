import { UserStatus } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import type Bridge from '..';
import { notifyOnUserChange, notifyOnUserChangeById } from '../../../../lib/notifyListener';

export default async function handleUserRegistered(this: Pick<Bridge, 'log'>, args: { nick: string; username: string; host: string }) {
	// Check if there is an user with the given username
	const user = await Users.findOne({
		'profile.irc.username': args.username,
	});

	// If there is no user, create one...
	if (!user) {
		this.log(`Registering ${args.username} with nick: ${args.nick}`);

		const userToInsert = {
			name: args.nick,
			username: `${args.username}-irc`,
			status: UserStatus.ONLINE,
			utcOffset: 0,
			active: true,
			type: 'user',
			profile: {
				irc: {
					fromIRC: true,
					nick: args.nick,
					username: args.username,
					hostname: args.host,
				},
			},
		};

		const { insertedId } = await Users.create(userToInsert);

		void notifyOnUserChangeById({ id: insertedId, clientAction: 'inserted' });
	} else {
		// ...otherwise, log the user in and update the information
		this.log(`Logging in ${args.username} with nick: ${args.nick}`);

		await Users.updateOne(
			{ _id: user._id },
			{
				$set: {
					'status': UserStatus.ONLINE,
					'profile.irc.nick': args.nick,
					'profile.irc.username': args.username,
					'profile.irc.hostname': args.host,
				},
			},
		);

		void notifyOnUserChange({ id: user._id, clientAction: 'updated', diff: { status: UserStatus.ONLINE } });
	}
}
