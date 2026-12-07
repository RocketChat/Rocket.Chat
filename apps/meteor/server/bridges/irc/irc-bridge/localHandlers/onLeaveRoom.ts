import type { IRoom, IUser } from '@rocket.chat/core-typings';

import type Bridge from '..';

export default async function handleOnLeaveRoom(this: Pick<Bridge, 'sendCommand'>, { user }: { user: IUser }, room: IRoom) {
	this.sendCommand('leftChannel', { room, user });
}
