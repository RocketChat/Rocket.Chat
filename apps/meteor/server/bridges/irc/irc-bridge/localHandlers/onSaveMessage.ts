import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { Subscriptions, Users } from '@rocket.chat/models';

import type Bridge from '..';
import { SystemLogger } from '../../../../lib/logger/system';
import type { IrcUser } from '../IrcUser';

export default async function handleOnSaveMessage(this: Pick<Bridge, 'sendCommand'>, message: IMessage, to: IRoom) {
	let toIdentification: string | undefined;
	// Direct message
	if (to.t === 'd') {
		const subscriptions = Subscriptions.findByRoomId(to._id);
		for await (const subscription of subscriptions) {
			if (subscription.u._id !== message.u._id) {
				const userData = await Users.findOne<IrcUser>({ username: subscription.u.username });
				toIdentification = userData ? userData.profile?.irc?.nick || userData.username : subscription.u.username;
			}
		}

		if (!toIdentification) {
			SystemLogger.error('[irc][server] Target user not found');
			return;
		}
	} else {
		toIdentification = `#${to.name}`;
	}

	const user = await Users.findOne({ _id: message.u._id });

	if (!user) {
		return;
	}

	this.sendCommand('sentMessage', { to: toIdentification, user, message: message.msg });
}
