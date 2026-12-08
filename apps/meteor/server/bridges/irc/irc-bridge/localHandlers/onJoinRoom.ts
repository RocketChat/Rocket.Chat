import type { IRoom, IUser } from '@rocket.chat/core-typings';

import type Bridge from '..';

export default function handleOnJoinRoom(this: Bridge, user: IUser, room: IRoom) {
	this.sendCommand('joinedChannel', { room, user });
}
