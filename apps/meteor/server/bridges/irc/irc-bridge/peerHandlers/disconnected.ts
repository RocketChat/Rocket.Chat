import { UserStatus } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { notifyOnUserChange } from '../../../../lib/notifyListener';

export default async function handleQUIT(args: { nick: string }) {
	const user = await Users.findOne({
		'profile.irc.nick': args.nick,
	});

	if (!user) {
		throw new Error(`Could not find a user with nick ${args.nick}`);
	}

	await Users.updateOne(
		{ _id: user._id },
		{
			$set: {
				status: UserStatus.OFFLINE,
			},
		},
	);

	void notifyOnUserChange({ id: user._id, clientAction: 'updated', diff: { status: UserStatus.OFFLINE } });
}
