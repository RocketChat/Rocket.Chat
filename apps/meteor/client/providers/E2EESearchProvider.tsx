import type { ISearchIndexBackend } from '@rocket.chat/desktop-api';
import type { E2EESearchContextValue, E2EESearchIndex } from '@rocket.chat/ui-contexts';
import { E2EESearchContext } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { useMemo } from 'react';

import {
	e2eSearchIndexRuntime,
	e2eSearchIndexSession,
	e2eSearchIndexSettings,
	e2eSearchIndexWriter,
	startIndexingSearchRoom,
} from '../lib/e2ee/rocketchat.e2e';
import { getSearchIndexBackend } from '../lib/e2eeSearch/desktopSearchIndexBackend';
import { toRoomCoverage } from '../lib/e2eeSearch/roomCoverage';
import { searchLocalIndex } from '../lib/e2eeSearch/searchLocalIndex';
import { Messages, Users } from '../stores';

const indexes = new WeakMap<ISearchIndexBackend, E2EESearchIndex>();
let lastIndexId = 0;

// The session gives each open of the index its own backend object, so each open gets its own `id`.
const toIndex = (backend: ISearchIndexBackend): E2EESearchIndex => {
	let index = indexes.get(backend);
	if (!index) {
		index = {
			id: ++lastIndexId,
			search: ({ rid, ...params }) =>
				searchLocalIndex(backend, {
					...params,
					rid,
					resolveUid: (username) => findLoadedUid(rid, username),
				}),
			getRoomCoverage: async (rid) => toRoomCoverage(await backend.getRoomState(rid), e2eSearchIndexRuntime.getRoomBackfill(rid)),
		};
		indexes.set(backend, index);
	}
	return index;
};

// Looks only at data that the client already has, so a `from:` filter needs no user lookup request.
const findLoadedUid = (rid: string, username: string) =>
	Users.state.find((user) => user.username?.toLowerCase() === username)?._id ??
	Messages.state.find((message) => message.rid === rid && message.u?.username?.toLowerCase() === username)?.u._id;

const hostValue: Omit<E2EESearchContextValue, 'available' | 'canIndexRoom'> = {
	status: {
		get: e2eSearchIndexSession.getStatus,
		subscribe: e2eSearchIndexSession.subscribeToStatus,
	},
	settings: {
		get: e2eSearchIndexSettings.get,
		subscribe: e2eSearchIndexSettings.subscribe,
	},
	progress: {
		get: e2eSearchIndexRuntime.getProgress,
		subscribe: e2eSearchIndexRuntime.subscribe,
	},
	indexVersion: {
		get: e2eSearchIndexWriter.getVersion,
		subscribe: e2eSearchIndexWriter.subscribe,
	},
	index: {
		get: () => {
			const backend = e2eSearchIndexSession.getActiveBackend();
			return backend && backend === e2eSearchIndexRuntime.getSearchableBackend() ? toIndex(backend) : undefined;
		},
		subscribe: (listener) => {
			const unsubscribeSession = e2eSearchIndexSession.subscribe(listener);
			const unsubscribeRuntime = e2eSearchIndexRuntime.subscribe(listener);
			return () => {
				unsubscribeSession();
				unsubscribeRuntime();
			};
		},
	},
	queryLoadedMessageAuthor: (messageId) => ({
		get: () => Messages.state.get(messageId)?.u,
		subscribe: (callback) => Messages.useStore.subscribe(callback),
	}),
	indexRoom: startIndexingSearchRoom,
	openSettings: () => e2eSearchIndexSettings.openSettings(),
	requestRoomCatchUp: (rid) => e2eSearchIndexRuntime.requestRoomCatchUp(rid),
};

const E2EESearchProvider = ({ children }: { children?: ReactNode }) => {
	const value = useMemo<E2EESearchContextValue>(() => {
		const backend = getSearchIndexBackend();
		// An older desktop app cannot add a room from the search: only its settings can.
		return {
			...hostValue,
			available: !!backend,
			canIndexRoom: !!backend?.indexRoom,
		};
	}, []);

	return <E2EESearchContext.Provider value={value}>{children}</E2EESearchContext.Provider>;
};

export default E2EESearchProvider;
