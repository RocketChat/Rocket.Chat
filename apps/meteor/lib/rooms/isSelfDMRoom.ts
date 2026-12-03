import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { isDirectMessageRoom } from '@rocket.chat/core-typings';

export const isSelfDMRoom = (room: Pick<IRoom, 't' | 'uids'> | undefined, uid: IUser['_id'] | null | undefined): boolean =>
	Boolean(uid && room && isDirectMessageRoom(room) && room.uids?.length && room.uids.every((id) => id === uid));
