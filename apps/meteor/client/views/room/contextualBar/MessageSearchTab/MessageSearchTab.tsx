import { MessageDivider, Throbber } from '@rocket.chat/fuselage';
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
import { useE2EESearchActions, useRoomToolbox, useUserPreference } from '@rocket.chat/ui-contexts';
import { useState, memo, Fragment, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Virtuoso } from 'react-virtuoso';

import ListViewport from '../../../../components/ListViewport';
import RoomMessage from '../../../../components/message/variants/RoomMessage';
import SystemMessage from '../../../../components/message/variants/SystemMessage';
import ResultsLiveRegion from '../../../../components/ResultsLiveRegion';
import { useFormatDate } from '../../../../hooks/useFormatDate';
import { useMessageRowListNavigation } from '../../../../hooks/useMessageRowListNavigation';
import { useRoom, useRoomSubscription } from '../../contexts/RoomContext';
import { isMessageNewDay } from '../../MessageList/lib/isMessageNewDay';
import MessageListErrorBoundary from '../../MessageList/MessageListErrorBoundary';
import MessageListProvider from '../../MessageList/providers/MessageListProvider';
import LocalMessageSearchResults from './components/LocalMessageSearchResults';
import LocalSearchIndexRoomPromptWithData from './components/LocalSearchIndexRoomPromptWithData';
import LocalSearchIndexStatusWithData from './components/LocalSearchIndexStatusWithData';
import LocalSearchIndexUnavailable from './components/LocalSearchIndexUnavailable';
import MessageSearchForm from './components/MessageSearchForm';
import { useMessageSearchProviderQuery } from './hooks/useMessageSearchProviderQuery';
import { useRoomMessageSearch } from './hooks/useRoomMessageSearch';

const MessageSearchTab = () => {
	const { t } = useTranslation();
	const searchListId = useId();
	const searchListRef = useMessageRowListNavigation();
	const formatDate = useFormatDate();
	const { closeTab } = useRoomToolbox();
	const subscription = useRoomSubscription();
	const showUserAvatar = !!useUserPreference<boolean>('displayAvatars');
	const { openSettings } = useE2EESearchActions();
	const room = useRoom();

	const providerQuery = useMessageSearchProviderQuery();

	const [{ searchText, globalSearch }, handleSearch] = useState({ searchText: '', globalSearch: false });
	const {
		localSearch,
		roomChosen,
		localIndex,
		indexOpen,
		indexStatus,
		hits,
		serverMessages,
		isServerSearchSuccess,
		isServerSearchPending,
		showHitList,
		showLoading,
		showNoResults,
		resultsShown,
		shouldAnnounceResults,
		itemCount,
		loadingMore,
		loadMore,
		onEndReached,
	} = useRoomMessageSearch({ searchText, globalSearch });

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
				<ResultsLiveRegion shouldAnnounce={shouldAnnounceResults} itemCount={itemCount} />
				{providerQuery.isSuccess && localSearch && (
					<>
						{roomChosen ? (
							<LocalSearchIndexStatusWithData index={localIndex} rid={room._id} />
						) : (
							<LocalSearchIndexRoomPromptWithData rid={room._id} />
						)}
						{!indexOpen && indexStatus !== 'opening' && <LocalSearchIndexUnavailable status={indexStatus} onOpenSettings={openSettings} />}
						{showLoading && <Throbber role='progressbar' aria-label={t('Loading')} />}
						{showNoResults && <ContextualbarEmptyContent title={t('No_results_found')} />}
						{showHitList && (
							<LocalMessageSearchResults
								id={searchListId}
								hits={hits}
								showUserAvatar={showUserAvatar}
								onEndReached={onEndReached}
								loadingMore={loadingMore}
							/>
						)}
					</>
				)}
				{providerQuery.isSuccess && !localSearch && (
					<>
						{searchText && isServerSearchPending && <ContextualbarSkeletonContent />}
						{isServerSearchSuccess && (
							<ListViewport id={searchListId} ref={searchListRef}>
								{serverMessages.length === 0 && <ContextualbarEmptyContent title={t('No_results_found')} />}
								{serverMessages.length > 0 && (
									<MessageListErrorBoundary>
										<MessageListProvider>
											<VirtualizedScrollbars>
												<Virtuoso
													totalCount={serverMessages.length}
													overscan={25}
													data={serverMessages}
													itemContent={(index, message) => {
														const previous = serverMessages[index - 1];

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
													endReached={loadMore}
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
