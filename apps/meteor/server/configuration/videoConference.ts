import type { IRoom } from '@rocket.chat/core-typings';
import { Rooms } from '@rocket.chat/models';

import { videoConfTypes } from '../lib/videoConfTypes';

export function configureVideoConference(): void {
	videoConfTypes.registerVideoConferenceType(
		{ type: 'videoconference', ringing: true },
		async ({ _id, t }, allowRinging) => {
			if (!allowRinging || t !== 'd') {
				return false;
			}

			const room = await Rooms.findOneById<Pick<IRoom, 'uids'>>(_id, { projection: { uids: 1 } });

			return Boolean(room?.uids && room.uids.length > 2);
		},
		0,
	);
}
