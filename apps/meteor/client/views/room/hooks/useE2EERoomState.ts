import type { E2ERoomState } from '@rocket.chat/ddp-client/e2ee';
import { useSyncExternalStore } from 'react';

import { useE2EERoom } from './useE2EERoom';

const noRoomState = {
	get: (): E2ERoomState | undefined => undefined,
	subscribe: () => () => undefined,
};

export const useE2EERoomState = (rid: string): E2ERoomState | undefined => {
	const { get, subscribe } = useE2EERoom(rid)?.state ?? noRoomState;
	return useSyncExternalStore(subscribe, get);
};
