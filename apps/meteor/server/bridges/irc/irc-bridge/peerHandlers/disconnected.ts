import { UserStatus } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { notifyOnUserChange } from '../../../../lib/notifyListener';

export default async function handleQUIT(args: { nick: string }) {
	const user = await Users.findOneByIrcNick(args.nick, { projection: { _id: 1 } });

	if (!user) {
		throw new Error(`Could not find a user with nick ${args.nick}`);
	}

	await Users.updatePresenceAndStatus(user._id, { status: UserStatus.OFFLINE });

	void notifyOnUserChange({ id: user._id, clientAction: 'updated', diff: { status: UserStatus.OFFLINE } });
}
