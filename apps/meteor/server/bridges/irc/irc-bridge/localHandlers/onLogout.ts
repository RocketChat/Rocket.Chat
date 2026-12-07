import type { IUser } from '@rocket.chat/core-typings';

import type Bridge from '..';

export default function handleOnLogout(this: Bridge, user: IUser) {
	this.loggedInUsers = this.loggedInUsers.filter((id) => id !== user._id);

	this.sendCommand('disconnected', { user });
}
