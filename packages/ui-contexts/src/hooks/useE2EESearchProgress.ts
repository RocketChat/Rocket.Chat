import { useContext, useSyncExternalStore } from 'react';

import { E2EESearchContext } from '../E2EESearchContext.js';
import type { E2EESearchProgress } from '../E2EESearchContext.js';

/** The indexing progress while the index is open, or `undefined`. */
export const useE2EESearchProgress = (): E2EESearchProgress | undefined => {
	const { progress } = useContext(E2EESearchContext);
	return useSyncExternalStore(progress.subscribe, progress.get);
};
