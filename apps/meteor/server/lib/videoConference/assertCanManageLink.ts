import { VideoConf } from '@rocket.chat/core-services';
import type { IUser, IVideoConferenceRoom } from '@rocket.chat/core-typings';

import { canManageConferenceRoom } from './canManageConferenceRoom';

/** Refuses unless the link exists and the user may manage the links of its room. */
export const assertCanManageLink = async (
	user: Pick<IUser, '_id' | 'roles'>,
	conferenceRoomId: IVideoConferenceRoom['_id'],
): Promise<void> => {
	const link = await VideoConf.getRoom(conferenceRoomId);
	if (!link) {
		throw new Error('error-invalid-conference-room');
	}

	if (!(await canManageConferenceRoom(user, link.rid))) {
		throw new Error('error-not-allowed');
	}
};
