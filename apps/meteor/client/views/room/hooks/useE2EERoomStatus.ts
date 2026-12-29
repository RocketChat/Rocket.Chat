import { canResetE2ERoomKey, getE2EEBlockReason, isE2ERoomKeyPending } from '@rocket.chat/ddp-client/e2ee';

import { useE2EERoomState } from './useE2EERoomState';
import { useE2EEState } from './useE2EEState';

export const useE2EERoomStatus = (rid: string) => {
	const state = useE2EEState();
	const roomState = useE2EERoomState(rid);

	return {
		blockedBy: getE2EEBlockReason(state, roomState),
		isKeyPending: isE2ERoomKeyPending(roomState),
		canResetKey: canResetE2ERoomKey(state, roomState),
	};
};
