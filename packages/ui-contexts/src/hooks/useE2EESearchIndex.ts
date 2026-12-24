import { useContext, useSyncExternalStore } from 'react';

import { E2EESearchContext } from '../E2EESearchContext.js';
import type { E2EESearchIndex } from '../E2EESearchContext.js';

/** The local search index of decrypted messages while it is open, or `undefined`. */
export const useE2EESearchIndex = (): E2EESearchIndex | undefined => {
	const { index } = useContext(E2EESearchContext);
	return useSyncExternalStore(index.subscribe, index.get);
};
