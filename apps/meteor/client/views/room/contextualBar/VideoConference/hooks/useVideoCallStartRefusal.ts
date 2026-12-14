import { isRoomFederated } from '@rocket.chat/core-typings';
import { usePermission } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useRoom, useUserIsSubscribed } from '../../../contexts/RoomContext';

/** Why the open room refuses the user starting a call in it, or `undefined` when it does not. */
export const useVideoCallStartRefusal = (): string | undefined => {
	const { t } = useTranslation();
	const room = useRoom();
	const subscribed = useUserIsSubscribed();
	const permittedToPostReadonly = usePermission('post-readonly', room._id);

	if (isRoomFederated(room) || (room.ro && !permittedToPostReadonly) || room.archived) {
		return t('core.Video_Call_unavailable_for_this_type_of_room');
	}

	// A room open only as a preview can't start a call: the call is the members', so the user is told to join first
	// rather than shown a call that fails. An omnichannel room is served by agents who need not have joined it.
	if (!subscribed && room.t !== 'l') {
		return t('Join_the_room_to_start_a_call');
	}

	return undefined;
};
