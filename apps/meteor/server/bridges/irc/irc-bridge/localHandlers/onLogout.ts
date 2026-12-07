import type { IUser } from '@rocket.chat/core-typings';
import _ from 'underscore';

import type Bridge from '..';

export default async function handleOnLogout(this: Bridge, user: IUser) {
	this.loggedInUsers = _.without(this.loggedInUsers, user._id);

	this.sendCommand('disconnected', { user });
}
