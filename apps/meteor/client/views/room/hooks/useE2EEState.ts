import type { E2EEState } from '@rocket.chat/ddp-client/e2ee';
import { useE2EE } from '@rocket.chat/ui-contexts';
import { useSyncExternalStore } from 'react';

export const useE2EEState = (): E2EEState => {
	const { state } = useE2EE();
	return useSyncExternalStore(state.subscribe, state.get);
};
