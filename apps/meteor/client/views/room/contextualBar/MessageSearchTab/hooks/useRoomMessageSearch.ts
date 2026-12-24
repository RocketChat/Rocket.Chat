import type { IMessage } from '@rocket.chat/core-typings';
import type { E2EESearchHit, E2EESearchIndex, E2EESearchStatus } from '@rocket.chat/ui-contexts';
import { useE2EESearchActions, useE2EESearchIndex, useE2EESearchSettings, useE2EESearchStatus, useUser } from '@rocket.chat/ui-contexts';
import { useState } from 'react';

import { parseLocalSearchQuery, withoutSearchOrder } from '../../../../../lib/e2eeSearch/parseLocalSearchQuery';
import { MAX_LOCAL_SEARCH_LIMIT } from '../../../../../lib/e2eeSearch/searchLocalIndex';
import type { SearchListHit } from '../../../../../lib/e2eeSearch/serverSearchHits';
import { mergeSearchHits, toServerSearchHit } from '../../../../../lib/e2eeSearch/serverSearchHits';
import { useRoom, useRoomSubscription } from '../../../contexts/RoomContext';
import { canLoadMoreLocalHits, useLocalMessageSearchQuery } from './useLocalMessageSearchQuery';
import { useLocalSearchIndexRoomCatchUp } from './useLocalSearchIndexRoomCatchUp';
import { useMessageSearchProviderQuery } from './useMessageSearchProviderQuery';
import { useMessageSearchQuery } from './useMessageSearchQuery';

type RoomMessageSearchParams = {
	searchText: string;
	globalSearch: boolean;
};

type RoomMessageSearch = {
	/** The room is searched in the local index (its encrypted messages) and on the server (the others). */
	localSearch: boolean;
	/** The device indexes this room. Another encrypted room asks the user first. */
	roomChosen: boolean;
	/** The open index, when this room is searched in it. */
	localIndex: E2EESearchIndex | undefined;
	/** The index is open, also when this room is not one that the device indexes. */
	indexOpen: boolean;
	indexStatus: E2EESearchStatus;
	/** The hits of the local search, merged with the server hits. */
	hits: SearchListHit[];
	/** The messages of the server search of a room that has no local search. */
	serverMessages: IMessage[];
	isServerSearchSuccess: boolean;
	isServerSearchPending: boolean;
	showHitList: boolean;
	showLoading: boolean;
	showNoResults: boolean;
	/** The results of the search text are all there, for the screen reader and the search form. */
	resultsShown: boolean;
	shouldAnnounceResults: boolean;
	itemCount: number;
	loadingMore: boolean;
	loadMore: () => void;
	/** Set while more local hits can exist. */
	onEndReached: (() => void) | undefined;
};

type ListHitsParams = {
	localHits: E2EESearchHit[];
	serverDocs: IMessage[];
	searchText: string;
	dateWindow: { from?: number; to?: number } | undefined;
	canLoadMoreLocal: boolean;
	canLoadMoreServer: boolean;
};

/** Merges the hits of the local index and the server messages into the list, newest first. */
const listHits = ({ localHits, serverDocs, searchText, dateWindow, canLoadMoreLocal, canLoadMoreServer }: ListHitsParams) => {
	// At the most hits that a local search lists, older local hits can still exist: the list stops at the oldest one. The
	// hits of a placeholder are of the same text, so they count too.
	const localAtCap = localHits.length >= MAX_LOCAL_SEARCH_LIMIT;
	const localOldestTs = localHits.at(-1)?.ts;
	const serverOldestTs = serverDocs.length ? Math.min(...serverDocs.map(({ ts }) => new Date(ts).getTime())) : undefined;
	// Past the oldest local hit at the cap, no server hit can show, so the server search stops loading.
	const serverHitsCanShow = !localAtCap || serverOldestTs === undefined || localOldestTs === undefined || serverOldestTs > localOldestTs;
	const hits = mergeSearchHits([
		{
			hits: localHits.map((hit) => ({ ...hit, encrypted: true })),
			mayHaveMore: canLoadMoreLocal || localAtCap,
			oldestTs: localOldestTs,
		},
		{
			hits: serverDocs.flatMap((message) => toServerSearchHit(message, searchText, dateWindow) ?? []),
			mayHaveMore: canLoadMoreServer,
			oldestTs: serverOldestTs,
		},
	]);
	return { hits, serverHitsCanShow };
};

type PanelStateParams = {
	hasText: boolean;
	localSearch: boolean;
	hitCount: number;
	canLoadMoreHits: boolean;
	localDone: boolean;
	localPending: boolean;
	localPlaceholder: boolean;
	serverPending: boolean;
	serverSuccess: boolean;
	serverPlaceholder: boolean;
};

/** What the results area shows: the hit list, the loading mark, the empty state, and whether the results are announced. */
const toPanelState = (state: PanelStateParams) => {
	const { hasText, localSearch, hitCount, canLoadMoreHits, localDone, serverPending } = state;
	// The list stays while more hits can exist, also with none yet: an older page can still bring some.
	const showHitList = hasText && (hitCount > 0 || canLoadMoreHits || state.serverPlaceholder || state.localPlaceholder);
	// In an encrypted room, the results are shown once both searches of a text are done.
	const resultsShown = localSearch ? hasText && localDone && !serverPending : state.serverSuccess;
	return {
		showHitList,
		showLoading: hasText && (!localDone || state.localPending || serverPending),
		showNoResults: hasText && localDone && !serverPending && !showHitList,
		resultsShown,
		shouldAnnounceResults: resultsShown && (!localSearch || hitCount > 0 || !showHitList),
	};
};

/** Whether the room is searched in the local index, and with which index. */
const useLocalSearchScope = () => {
	const room = useRoom();
	const subscription = useRoomSubscription();
	const index = useE2EESearchIndex();
	const { available } = useE2EESearchActions();
	const searchSettings = useE2EESearchSettings();
	// This device searches encrypted rooms in its local index: the user turned it on and the app has an index.
	const indexExpected = searchSettings?.enabled === true && available;
	const indexStatus = useE2EESearchStatus();
	// The device indexes only the rooms that the user chose. Another encrypted room asks the user first.
	const roomChosen = searchSettings?.rooms.includes(room._id) ?? false;
	// A chosen room keeps its encrypted messages in the index after its encryption is turned off, until the user leaves it.
	const localRoom = !!room.encrypted || (roomChosen && !!subscription);
	// A room that is not chosen has no hits in the index, also while a removal of its hits is still running.
	const localIndex = localRoom && roomChosen ? index : undefined;
	// The local index finds the encrypted messages, and the server search finds the others.
	const localSearch = !!localIndex || (localRoom && indexExpected);
	return { localSearch, roomChosen, localIndex, indexOpen: !!index, indexStatus };
};

/** The search of the messages of the room, merging the local search of the encrypted messages and the server search. */
export const useRoomMessageSearch = ({ searchText, globalSearch }: RoomMessageSearchParams): RoomMessageSearch => {
	const providerQuery = useMessageSearchProviderQuery();
	const pageSize = Math.max(1, Number(providerQuery.data?.settings?.PageSize) || 10);
	const [localPageCount, setLocalPageCount] = useState(1);
	const limit = localPageCount * pageSize;
	const room = useRoom();
	const utcOffset = useUser()?.utcOffset;
	const { localSearch, roomChosen, localIndex, indexOpen, indexStatus } = useLocalSearchScope();

	const localQuery = useLocalMessageSearchQuery({ index: localIndex, searchText, limit });
	useLocalSearchIndexRoomCatchUp(room._id, !!localIndex);
	const canLoadMoreLocal = canLoadMoreLocalHits(localQuery, limit);
	// With no open index, only the server search runs: the local part is done unless the index is still opening.
	const localDone = localIndex ? localQuery.isSuccess || localQuery.isError : indexStatus !== 'opening';
	const {
		data: messageSearchData,
		isPending,
		isPlaceholderData: isServerPlaceholder,
		hasNextPage,
		isFetchingNextPage,
		fetchNextPage,
	} = useMessageSearchQuery({
		searchText: localSearch ? withoutSearchOrder(searchText) : searchText,
		pageSize,
		globalSearch: globalSearch && !localSearch,
		enabled: !localSearch || !!searchText.trim(),
		// The list merges the server hits with the local hits of the new text, so it never shows hits of another text.
		keepOtherSearchResults: !localSearch,
	});
	// A next page that fails sets the query to an error, but the pages before it stay.
	const hasServerResults = !!messageSearchData;
	const serverDocs = localSearch && searchText.trim() && messageSearchData ? messageSearchData : [];
	// TODO: drop this filter of the server hits when the server date filter adds `utcOffset` with the right sign (parseMessageSearchQuery.ts)
	const dateWindow = localSearch ? parseLocalSearchQuery(searchText, { utcOffset }) : undefined;
	const canLoadMoreServer = hasNextPage && !isServerPlaceholder;
	const { hits: listedHits, serverHitsCanShow } = listHits({
		localHits: localQuery.data ?? [],
		serverDocs,
		searchText,
		dateWindow,
		canLoadMoreLocal,
		canLoadMoreServer,
	});
	const hits = localSearch ? listedHits : [];
	const canLoadMoreHits = canLoadMoreLocal || (canLoadMoreServer && serverHitsCanShow);
	const panel = toPanelState({
		hasText: !!searchText.trim(),
		localSearch,
		hitCount: hits.length,
		canLoadMoreHits,
		localDone,
		localPending: !!localIndex && localQuery.isPending,
		localPlaceholder: localQuery.isPlaceholderData,
		serverPending: isPending,
		serverSuccess: hasServerResults,
		serverPlaceholder: isServerPlaceholder,
	});
	const loadMore = () => {
		if (canLoadMoreLocal) {
			setLocalPageCount((count) => count + 1);
		}
		if (canLoadMoreServer && (!localSearch || serverHitsCanShow) && !isFetchingNextPage) {
			void fetchNextPage();
		}
	};

	return {
		localSearch,
		roomChosen,
		localIndex,
		indexOpen,
		indexStatus,
		hits,
		serverMessages: messageSearchData ?? [],
		isServerSearchSuccess: hasServerResults,
		isServerSearchPending: isPending,
		...panel,
		itemCount: (localSearch ? hits.length : messageSearchData?.length) ?? 0,
		loadingMore: isServerPlaceholder || isFetchingNextPage || localQuery.isPlaceholderData,
		loadMore,
		onEndReached: canLoadMoreHits ? loadMore : undefined,
	};
};
