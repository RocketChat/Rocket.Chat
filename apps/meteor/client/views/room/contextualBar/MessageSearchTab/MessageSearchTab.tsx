import { Button, Callout, MessageDivider, Throbber } from '@rocket.chat/fuselage';
import { MessageTypes } from '@rocket.chat/message-types';
import {
	ContextualbarClose,
	ContextualbarContent,
	ContextualbarHeader,
	ContextualbarTitle,
	ContextualbarIcon,
	ContextualbarSection,
	ContextualbarDialog,
	VirtualizedScrollbars,
	ContextualbarEmptyContent,
	ContextualbarSkeletonContent,
} from '@rocket.chat/ui-client';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useRoomToolbox, useUserPreference, useSetting, useUser } from '@rocket.chat/ui-contexts';
import { useState, memo, Fragment, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Virtuoso } from 'react-virtuoso';

import ListViewport from '../../../../components/ListViewport';
import RoomMessage from '../../../../components/message/variants/RoomMessage';
import SystemMessage from '../../../../components/message/variants/SystemMessage';
import ResultsLiveRegion from '../../../../components/ResultsLiveRegion';
import { useE2EESearchSettings } from '../../../../hooks/useE2EESearchSettings';
import { useFormatDate } from '../../../../hooks/useFormatDate';
import { useMessageRowListNavigation } from '../../../../hooks/useMessageRowListNavigation';
import { e2eSearchIndexSettings } from '../../../../lib/e2ee/rocketchat.e2e';
import { parseLocalSearchQuery, withoutSearchOrder } from '../../../../lib/e2eeSearch/parseLocalSearchQuery';
import type { SearchIndexStatus } from '../../../../lib/e2eeSearch/searchIndexSession';
import { MAX_LOCAL_SEARCH_LIMIT } from '../../../../lib/e2eeSearch/searchLocalIndex';
import { mergeSearchHits, toServerSearchHit } from '../../../../lib/e2eeSearch/serverSearchHits';
import { useRoom, useRoomSubscription } from '../../contexts/RoomContext';
import { isMessageNewDay } from '../../MessageList/lib/isMessageNewDay';
import MessageListErrorBoundary from '../../MessageList/MessageListErrorBoundary';
import MessageListProvider from '../../MessageList/providers/MessageListProvider';
import LocalMessageSearchResults from './components/LocalMessageSearchResults';
import LocalSearchIndexRoomPrompt from './components/LocalSearchIndexRoomPrompt';
import LocalSearchIndexStatus from './components/LocalSearchIndexStatus';
import MessageSearchForm from './components/MessageSearchForm';
import { canLoadMoreLocalHits, useLocalMessageSearchQuery } from './hooks/useLocalMessageSearchQuery';
import { useLocalSearchIndexBackend, useLocalSearchIndexStatus } from './hooks/useLocalSearchIndexBackend';
import { useLocalSearchIndexRoomCatchUp } from './hooks/useLocalSearchIndexChanges';
import { useLocalSearchIndexExpected } from './hooks/useLocalSearchIndexExpected';
import { useMessageSearchProviderQuery } from './hooks/useMessageSearchProviderQuery';
import { useMessageSearchQuery } from './hooks/useMessageSearchQuery';
import LocalSearchIndexStatusPanel from './layout/LocalSearchIndexStatusPanel';

/** Why encrypted messages are not searched while no index is open. */
const noIndexNotes = {
	closed: 'E2E_Local_Search_Index_Closed',
	opening: 'E2E_Local_Search_Index_Closed',
	open: 'E2E_Local_Search_Index_Closed',
	failed: 'E2E_Local_Search_Index_Failed',
	unavailable: 'E2E_Local_Search_Unavailable',
} as const satisfies Record<SearchIndexStatus, TranslationKey>;

// TODO: Refactor this component to isolate the data from the visual
const MessageSearchTab = () => {
	const { t } = useTranslation();
	const searchListId = useId();
	const searchListRef = useMessageRowListNavigation();
	const formatDate = useFormatDate();
	const { closeTab } = useRoomToolbox();
	const pageSize = useSetting('PageSize', 10);

	const [limit, setLimit] = useState(pageSize);
	const room = useRoom();
	const subscription = useRoomSubscription();
	const showUserAvatar = !!useUserPreference<boolean>('displayAvatars');
	const utcOffset = useUser()?.utcOffset;

	const providerQuery = useMessageSearchProviderQuery();

	const [{ searchText, globalSearch }, handleSearch] = useState({ searchText: '', globalSearch: false });
	const indexBackend = useLocalSearchIndexBackend();
	const indexExpected = useLocalSearchIndexExpected();
	const indexStatus = useLocalSearchIndexStatus();
	// The device indexes only the rooms that the user chose. Another encrypted room asks the user first.
	const roomChosen = useE2EESearchSettings()?.rooms.includes(room._id) ?? false;
	// A chosen room keeps its encrypted messages in the index after its encryption is turned off, until the user leaves it.
	const localRoom = !!room.encrypted || (roomChosen && !!subscription);
	// A room that is not chosen has no hits in the index, also while a removal of its hits is still running.
	const localBackend = localRoom && roomChosen ? indexBackend : undefined;
	// The local index finds the encrypted messages, and the server search finds the others.
	const localSearch = !!localBackend || (localRoom && indexExpected);
	const localQuery = useLocalMessageSearchQuery({ backend: localBackend, searchText, limit });
	useLocalSearchIndexRoomCatchUp(room._id, !!localBackend);
	const canLoadMoreLocal = canLoadMoreLocalHits(localQuery, limit);
	// With no open index, only the server search runs: the local part is done unless the index is still opening.
	const localDone = localBackend ? localQuery.isSuccess || localQuery.isError : indexStatus !== 'opening';
	const {
		isSuccess,
		data: messageSearchData,
		isPending,
		isPlaceholderData: isServerPlaceholder,
	} = useMessageSearchQuery({
		searchText: localSearch ? withoutSearchOrder(searchText) : searchText,
		limit,
		globalSearch: globalSearch && !localSearch,
		enabled: !localSearch || !!searchText.trim(),
		// The list merges the server hits with the local hits of the new text, so it never shows hits of another text.
		keepOtherSearchResults: !localSearch,
	});
	const serverDocs = localSearch && searchText.trim() && isSuccess ? messageSearchData : [];
	// TODO: drop this filter of the server hits when the server date filter adds `utcOffset` with the right sign (parseMessageSearchQuery.ts)
	const dateWindow = localSearch ? parseLocalSearchQuery(searchText, { utcOffset }) : undefined;
	const canLoadMoreServer = serverDocs.length >= limit && !isServerPlaceholder;
	const localHits = localQuery.data ?? [];
	// At the most hits that a local search lists, older local hits can still exist: the list stops at the oldest one. The
	// hits of a placeholder are of the same text, so they count too.
	const localAtCap = localHits.length >= MAX_LOCAL_SEARCH_LIMIT;
	const localOldestTs = localHits.at(-1)?.ts;
	const serverOldestTs = serverDocs.length ? Math.min(...serverDocs.map(({ ts }) => new Date(ts).getTime())) : undefined;
	// Past the oldest local hit at the cap, no server hit can show, so the server search stops loading.
	const serverHitsCanShow = !localAtCap || serverOldestTs === undefined || localOldestTs === undefined || serverOldestTs > localOldestTs;
	const hits = localSearch
		? mergeSearchHits([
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
			])
		: [];
	const canLoadMoreHits = canLoadMoreLocal || (canLoadMoreServer && serverHitsCanShow);
	// The list stays while more hits can exist, also with none yet: an older page can still bring some.
	const showHitList = !!searchText.trim() && (hits.length > 0 || canLoadMoreHits || isServerPlaceholder || localQuery.isPlaceholderData);
	const itemCount = (localSearch ? hits.length : messageSearchData?.length) ?? 0;
	// In an encrypted room, the results are shown once both searches of a text are done.
	const resultsShown = localSearch ? !!searchText.trim() && localDone && !isPending : isSuccess;

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				<ContextualbarIcon name='magnifier' />
				<ContextualbarTitle>{t('Search_Messages')}</ContextualbarTitle>
				<ContextualbarClose onClick={closeTab} />
			</ContextualbarHeader>
			{providerQuery.data && (
				<ContextualbarSection>
					<MessageSearchForm
						provider={providerQuery.data}
						onSearch={handleSearch}
						searchListId={searchListId}
						isSuccess={resultsShown}
						localSearch={localSearch}
						localIndexUnavailable={indexStatus === 'unavailable'}
					/>
				</ContextualbarSection>
			)}
			<ContextualbarContent flush>
				<ResultsLiveRegion shouldAnnounce={resultsShown && (!localSearch || hits.length > 0 || !showHitList)} itemCount={itemCount} />
				{providerQuery.isSuccess && localSearch && (
					<>
						{roomChosen ? <LocalSearchIndexStatus backend={localBackend} rid={room._id} /> : <LocalSearchIndexRoomPrompt rid={room._id} />}
						{!indexBackend && indexStatus !== 'opening' && (
							<LocalSearchIndexStatusPanel>
								<Callout
									type='warning'
									data-qa='local-search-index-unavailable'
									actions={
										indexStatus === 'unavailable' ? (
											<Button size='small' onClick={() => e2eSearchIndexSettings.openSettings()}>
												{t('E2E_Local_Search_Open_Settings')}
											</Button>
										) : undefined
									}
								>
									{t(noIndexNotes[indexStatus])}
								</Callout>
							</LocalSearchIndexStatusPanel>
						)}
						{searchText.trim() && (!localDone || (localBackend && localQuery.isPending) || isPending) && <Throbber />}
						{searchText.trim() && localDone && !isPending && !showHitList && <ContextualbarEmptyContent title={t('No_results_found')} />}
						{showHitList && (
							<LocalMessageSearchResults
								id={searchListId}
								hits={hits}
								showUserAvatar={showUserAvatar}
								onEndReached={canLoadMoreHits ? () => setLimit((limit) => limit + pageSize) : undefined}
								loadingMore={isServerPlaceholder || localQuery.isPlaceholderData}
							/>
						)}
					</>
				)}
				{providerQuery.isSuccess && !localSearch && (
					<>
						{searchText && isPending && <ContextualbarSkeletonContent />}
						{isSuccess && (
							<ListViewport id={searchListId} ref={searchListRef}>
								{messageSearchData.length === 0 && <ContextualbarEmptyContent title={t('No_results_found')} />}
								{messageSearchData.length > 0 && (
									<MessageListErrorBoundary>
										<MessageListProvider>
											<VirtualizedScrollbars>
												<Virtuoso
													totalCount={messageSearchData.length}
													overscan={25}
													data={messageSearchData}
													itemContent={(index, message) => {
														const previous = messageSearchData[index - 1];

														const newDay = isMessageNewDay(message, previous);

														const system = MessageTypes.isSystemMessage(message);

														const unread = subscription?.tunread?.includes(message._id) ?? false;
														const mention = subscription?.tunreadUser?.includes(message._id) ?? false;
														const all = subscription?.tunreadGroup?.includes(message._id) ?? false;

														return (
															<Fragment key={message._id}>
																{newDay && <MessageDivider>{formatDate(message.ts)}</MessageDivider>}

																{system ? (
																	<SystemMessage message={message} showUserAvatar={showUserAvatar} />
																) : (
																	<RoomMessage
																		message={message}
																		sequential={false}
																		unread={unread}
																		mention={mention}
																		all={all}
																		context='search'
																		searchText={searchText}
																		showUserAvatar={showUserAvatar}
																	/>
																)}
															</Fragment>
														);
													}}
													endReached={() => {
														setLimit((limit) => limit + pageSize);
													}}
												/>
											</VirtualizedScrollbars>
										</MessageListProvider>
									</MessageListErrorBoundary>
								)}
							</ListViewport>
						)}
					</>
				)}
				{providerQuery.isError && (
					<ContextualbarEmptyContent icon='circle-exclamation' iconVariation='danger' title={t('Search_current_provider_not_active')} />
				)}
			</ContextualbarContent>
		</ContextualbarDialog>
	);
};

export default memo(MessageSearchTab);
