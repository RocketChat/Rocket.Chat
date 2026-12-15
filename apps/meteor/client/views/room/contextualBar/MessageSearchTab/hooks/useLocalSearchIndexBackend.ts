import type { ISearchIndexBackend } from '@rocket.chat/desktop-api';
import { useMemo, useSyncExternalStore } from 'react';

import { e2eSearchIndexSession, e2eSearchIndexSettings, startIndexingSearchRoom } from '../../../../../lib/e2ee/rocketchat.e2e';
import { getSearchIndexBackend } from '../../../../../lib/e2eeSearch/desktopSearchIndexBackend';
import type { SearchIndexStatus } from '../../../../../lib/e2eeSearch/searchIndexSession';

/** The local search index of decrypted E2EE messages while it is open, or `undefined` (no desktop backend, locked, logged out). */
export const useLocalSearchIndexBackend = (): ISearchIndexBackend | undefined =>
	useSyncExternalStore(e2eSearchIndexSession.subscribe, e2eSearchIndexSession.getActiveBackend);

/** Whether the local search index is closed, opening, open, or failed to open. */
export const useLocalSearchIndexStatus = (): SearchIndexStatus =>
	useSyncExternalStore(e2eSearchIndexSession.subscribeToStatus, e2eSearchIndexSession.getStatus);

/** What the search panel can do for a room that this device does not index yet. */
export const useLocalSearchIndexRoomActions = (rid: string) =>
	useMemo(
		() => ({
			// An older desktop app cannot add a room from here: only its settings can.
			canIndexRoom: !!getSearchIndexBackend()?.indexRoom,
			indexRoom: (): Promise<boolean> => startIndexingSearchRoom(rid),
			openSettings: (): void => e2eSearchIndexSettings.openSettings(),
		}),
		[rid],
	);
