import { UserStatus } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import type Bridge from '..';
import { notifyOnUserChange, notifyOnUserChangeById } from '../../../../lib/notifyListener';

export default async function handleUserRegistered(this: Pick<Bridge, 'log'>, args: { nick: string; username: string; host: string }) {
	const user = await Users.loginIrcUser(args);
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
		this.log(`Logging in ${args.username} with nick: ${args.nick}`);

		void notifyOnUserChange({ id: user._id, clientAction: 'updated', diff: { status: UserStatus.ONLINE } });
	}
}
