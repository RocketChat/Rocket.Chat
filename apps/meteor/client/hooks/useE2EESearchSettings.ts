import type { E2EESearchSettings } from '@rocket.chat/desktop-api';
import { useSyncExternalStore } from 'react';

import { e2eSearchIndexSettings } from '../lib/e2ee/rocketchat.e2e';

/** The user's local search settings from the desktop app, or `undefined` while they are not loaded. */
export const useE2EESearchSettings = (): E2EESearchSettings | undefined =>
	useSyncExternalStore(e2eSearchIndexSettings.subscribe, e2eSearchIndexSettings.get);
