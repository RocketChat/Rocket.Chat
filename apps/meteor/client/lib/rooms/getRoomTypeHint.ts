import { isPrivateRoom, type IRoom } from '@rocket.chat/core-typings';
import type { TranslationKey } from '@rocket.chat/ui-contexts';

export const getRoomTypeHint = (room: Pick<IRoom, 'prid'>, roomType: IRoom['t']): TranslationKey => {
	const isPrivate = isPrivateRoom({ t: roomType });

	if (room.prid) {
		return isPrivate ? 'Discussion_private_hint' : 'Discussion_public_hint';
	}

	return isPrivate ? 'Only_invited_people' : 'Anyone_can_access';
};
