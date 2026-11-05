import { useContext, useSyncExternalStore } from 'react';

import { E2EESearchContext } from '../E2EESearchContext.js';
import type { E2EESearchStatus } from '../E2EESearchContext.js';

/** Whether the local search index is closed, opening, open, failed to open, or unavailable on this device. */
export const useE2EESearchStatus = (): E2EESearchStatus => {
	const { status } = useContext(E2EESearchContext);
	return useSyncExternalStore(status.subscribe, status.get);
};
