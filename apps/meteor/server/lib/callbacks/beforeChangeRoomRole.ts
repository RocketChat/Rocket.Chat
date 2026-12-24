import type { IRoom } from '@rocket.chat/core-typings';

import { Callbacks } from './callbacksBase';

export const beforeChangeRoomRole =
	Callbacks.create<
		(args: {
			fromUserId: string;
			userId: string;
			room: Pick<IRoom, '_id' | 't' | 'federated' | 'federation'>;
			role: 'moderator' | 'owner' | 'leader' | 'user';
		}) => void
	>('beforeChangeRoomRole');
