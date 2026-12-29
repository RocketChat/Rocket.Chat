import { useContext, useSyncExternalStore } from 'react';

import { E2EESearchContext } from '../E2EESearchContext.js';
import type { E2EESearchSettings } from '../E2EESearchContext.js';

/** The user's local search settings, or `undefined` while they are not loaded. */
export const useE2EESearchSettings = (): E2EESearchSettings | undefined => {
	const { settings } = useContext(E2EESearchContext);
	return useSyncExternalStore(settings.subscribe, settings.get);
};
