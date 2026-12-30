import { useContext, useSyncExternalStore } from 'react';

import { E2EESearchContext } from '../E2EESearchContext.js';

/** Counts the changes of the local search index (documents added or removed), so a search runs again after each one. */
export const useE2EESearchIndexVersion = (): number => {
	const { indexVersion } = useContext(E2EESearchContext);
	return useSyncExternalStore(indexVersion.subscribe, indexVersion.get);
};
