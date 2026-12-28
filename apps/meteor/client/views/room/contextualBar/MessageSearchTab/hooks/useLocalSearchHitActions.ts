import type { IMessage, IRoom } from '@rocket.chat/core-typings';

import { useJumpToMessage } from '../../../../../hooks/useJumpToMessage';
import { useGoToThread } from '../../../hooks/useGoToThread';

type OpenableHit = { id: IMessage['_id']; rid: IRoom['_id']; tmid?: IMessage['_id'] };

/** Opens a hit of the local search: its thread for a thread reply, else the message in the room. */
export const useLocalSearchHitActions = () => {
	const goToThread = useGoToThread();
	const jumpToMessage = useJumpToMessage();

	return {
		openHit: (hit: OpenableHit) => {
			if (hit.tmid) {
				goToThread({ rid: hit.rid, tmid: hit.tmid, msg: hit.id });
				return;
			}
			jumpToMessage(hit.id);
		},
	};
};
