import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { isThreadMessage } from '@rocket.chat/core-typings';
import { useDebouncedCallback } from '@rocket.chat/fuselage-hooks';
import { useSearchParameter, useSetting, useUserPreference } from '@rocket.chat/ui-contexts';
import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from 'react';
import { Fragment, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { VirtualizerHandle } from 'virtua';
import { VList } from 'virtua';

import { useMatrixNotice, visibleMatrixRevision } from '../../../lib/chats/matrixSendWait';
import { RoomManager } from '../../../lib/RoomManager';
import { useStoreScrollPosition } from '../body/hooks/useStoreScrollPosition';
import LoadingMessagesIndicator from '../body/LoadingMessagesIndicator';
import RetentionPolicyWarning from '../body/RetentionPolicyWarning';
import RoomForeword from '../body/RoomForeword/RoomForeword';
import { useChat } from '../contexts/ChatContext';
import { useRoomSubscription } from '../contexts/RoomContext';
import { useFirstUnreadMessageId } from '../hooks/useFirstUnreadMessageId';
import type { RetentionPolicy } from '../hooks/useRetentionPolicy';
import { SelectedMessagesProvider } from '../providers/SelectedMessagesProvider';
import { useIsSelecting } from './contexts/SelectedMessagesContext';
import { useKeepMountedMessages } from './hooks/useKeepMountedMessages';
import { useMatrixHistoryAbsences } from './hooks/useMatrixHistoryAbsences';
import { useMatrixOutboxRows } from './hooks/useMatrixOutboxRows';
import { useMessages } from './hooks/useMessages';
import { usePrependShift } from './hooks/usePrependShift';
import useTryToJumpToMessage from './hooks/useTryToJumpToMessage';
import { getDistanceFromBottom } from './lib/getDistanceFromBottom';
import { getMessageRows } from './lib/getMessageRows';
import { groupMatrixHistory } from './lib/groupMatrixHistory';
import { isMessageNewDay } from './lib/isMessageNewDay';
import { isMessageSequential } from './lib/isMessageSequential';
import MatrixHistoryPage from './MatrixHistoryPage';
import { MessageListItem } from './MessageListItem';
import MessageListProvider from './providers/MessageListProvider';

const MatrixVerificationRequest = lazy(() => import('./MatrixVerificationRequest'));

const AT_BOTTOM_THRESHOLD_PX = 60;

function joinedMatrixRoomId(room: IRoom, subscription: ReturnType<typeof useRoomSubscription>) {
	if (!subscription || subscription.status || !room.federated || (room.t !== 'p' && room.t !== 'd')) return;
	return room.federation?.mrid;
}

export type MessageListProps = {
	rid: IRoom['_id'];
	canPreview: boolean;
	hasMorePreviousMessages: boolean;
	isLoadingMoreMessages: boolean;
	user: IUser | null;
	room: IRoom;
	retentionPolicy: RetentionPolicy | undefined;
	hasMoreNextMessages: boolean;
	shouldJumpToBottom: boolean;
	isAtBottom: MutableRefObject<boolean>;
	scrollerRef: RefObject<HTMLElement | null>;
	isJumpingToMessage: boolean;
	setIsJumpingToMessage: Dispatch<SetStateAction<boolean>>;
	setUnreadCount: Dispatch<SetStateAction<number>>;
	setLastMessageDate: Dispatch<SetStateAction<Date | undefined>>;
	debouncedClearNewMessagesOnScroll: () => void;
	handleDateScroll: (topMessage: IMessage | undefined, offset: number) => void;
	setShouldJumpToBottom: Dispatch<SetStateAction<boolean>>;
	debouncedMessageRead: () => void;
	setKeepAtBottom: (keepAtBottom: () => void) => void;
};

export const MessageList = function MessageList({
	rid,
	canPreview,
	hasMorePreviousMessages,
	isLoadingMoreMessages,
	user,
	room,
	retentionPolicy,
	hasMoreNextMessages,
	shouldJumpToBottom,
	setShouldJumpToBottom,
	isAtBottom,
	scrollerRef,
	isJumpingToMessage,
	setIsJumpingToMessage,
	setUnreadCount,
	setLastMessageDate,
	debouncedClearNewMessagesOnScroll,
	handleDateScroll,
	debouncedMessageRead,
	setKeepAtBottom,
}: MessageListProps) {
	useLayoutEffect(() => {
		// FIXME: isAtBottom should be better calculated, as it does no alwas represent the correct value
		if (hasMoreNextMessages) {
			isAtBottom.current = false;
		}
	});

	const virtualizerRef = useRef<VirtualizerHandle | null>(null);
	const lastScrollSizeRef = useRef(0);

	const source = useMessages({ rid });
	const shift = usePrependShift(source);
	const firstUnreadMessageId = useFirstUnreadMessageId();
	const subscription = useRoomSubscription();
	const messageJumpParam = useSearchParameter('msg');
	const selecting = useIsSelecting();
	const away = useMatrixHistoryAbsences(source, {
		rid,
		roomId: joinedMatrixRoomId(room, subscription),
		uid: user?._id,
		ignored: subscription?.ignored,
	});
	const { messages, gaps } = useMemo(
		() => groupMatrixHistory(source, { firstUnreadMessageId, messageJumpParam, ignored: subscription?.ignored, selecting, away }),
		[source, firstUnreadMessageId, messageJumpParam, subscription?.ignored, selecting, away],
	);
	const showPageActions = messages.length < source.length && !isJumpingToMessage && !isLoadingMoreMessages;
	const leadingRows = canPreview ? 1 : 0;
	const outboxRows = useMatrixOutboxRows({
		rid,
		messages: source,
		firstIndex: messages.length + leadingRows,
		follow: !hasMoreNextMessages && !isJumpingToMessage && !messageJumpParam,
		isAtBottom,
		virtualizerRef,
	});
	const rowCount = messages.length + outboxRows.length;

	// Virtua's cache is positional, so only reuse it when the message count still matches the one it was captured against.
	const initialCacheRef = useRef(
		(() => {
			const store = RoomManager.getStore(rid);
			return store?.cacheMessageCount === rowCount ? store.cache : undefined;
		})(),
	);

	const rowsLength = rowCount + leadingRows;

	useEffect(() => {
		setKeepAtBottom(() => {
			if (virtualizerRef.current) {
				virtualizerRef.current.scrollToIndex(rowsLength, {
					align: 'end',
				});
			}
		});
	}, [rowsLength, setKeepAtBottom]);

	const keepMountedMessages = useKeepMountedMessages(messages, leadingRows, isThreadMessage);

	useTryToJumpToMessage({ rid, virtualizerRef, setIsJumpingToMessage, messages, leadingRows });

	const updateIsAtBottom = useCallback(
		(offset: number) => {
			if (!isRoomInitialized.current) {
				return;
			}

			if (hasMoreNextMessages) {
				isAtBottom.current = false;
				return;
			}

			const virtualizer = virtualizerRef.current;
			if (!virtualizer) {
				return;
			}

			isAtBottom.current = getDistanceFromBottom(scrollerRef.current, virtualizer, offset) <= AT_BOTTOM_THRESHOLD_PX;
			if (shouldJumpToBottom && isAtBottom.current) {
				setShouldJumpToBottom(false);
			}
		},
		[isAtBottom, scrollerRef, setShouldJumpToBottom, shouldJumpToBottom, hasMoreNextMessages],
	);

	const isRoomInitialized = useRef<boolean>(false);

	// The first unread id may only be computed after the room is initialized, so the messages already listed are checked too.
	const hasUnseenMessages = useMemo(() => {
		const lastSeen = subscription?.ls?.getTime();
		if (lastSeen === undefined) {
			return false;
		}
		for (let i = source.length - 1; i >= 0 && source[i].ts.getTime() > lastSeen; i--) {
			const message = source[i];
			if (message.u._id !== user?._id && (!message.tmid || message.tshow)) {
				return true;
			}
		}
		return false;
	}, [source, subscription?.ls, user?._id]);
	const hasUnreadMessages = Boolean(firstUnreadMessageId || hasUnseenMessages);

	// Scroll to bottom
	useEffect(() => {
		if (isJumpingToMessage || messageJumpParam) {
			if (!isRoomInitialized.current) {
				// Jump to message will have to load messages, thus removing the need to initialize the room here
				isRoomInitialized.current = true;
				setShouldJumpToBottom(false);
			}
			return;
		}

		if (!isRoomInitialized.current) {
			const store = RoomManager.getStore(rid);

			if (!store) {
				return;
			}

			if (!store?.atBottom && store?.scroll !== undefined) {
				// When unreads are present, always scroll to bottom
				if (hasUnreadMessages) {
					isRoomInitialized.current = true;
					setShouldJumpToBottom(true);
					return;
				}

				setShouldJumpToBottom(false);

				virtualizerRef.current?.scrollTo(store?.scroll);
				isAtBottom.current = false;
				isRoomInitialized.current = true;
				return;
			}
			setShouldJumpToBottom(true);
			isRoomInitialized.current = true;
		}

		const handle = virtualizerRef.current;
		const lastItemIndex = rowCount - 1;
		if (shouldJumpToBottom === true) {
			// When new messages arrive, this effect is triggered, but the latest message is not on the index, so it scrolls to the previous index
			// TODO: Find if there is a better way to scroll to the latest message
			handle?.scrollToIndex(lastItemIndex + 1, {
				align: 'center',
			});
		}
		// If new messages arrive and is at bottom, scroll to keep at bottom.
		if (isAtBottom.current && lastScrollSizeRef.current !== handle?.scrollSize && !isLoadingMoreMessages) {
			lastScrollSizeRef.current = handle?.scrollSize ?? 0;
			handle?.scrollToIndex(lastItemIndex + 1, {
				align: 'end',
			});
		}
	}, [
		isAtBottom,
		messages,
		rowCount,
		shouldJumpToBottom,
		isJumpingToMessage,
		isLoadingMoreMessages,
		messageJumpParam,
		rid,
		hasUnreadMessages,
		setShouldJumpToBottom,
	]);

	const storeScrollPosition = useStoreScrollPosition({ rid, isAtBottom, virtualizerRef, messagesLength: rowCount });

	const showUserAvatar = !!useUserPreference<boolean>('displayAvatars');
	const messageGroupingPeriod = useSetting('Message_GroupingPeriod', 300);
	const { t } = useTranslation();

	const rows = useMemo(
		() => getMessageRows(messages, { groupingPeriod: messageGroupingPeriod, firstUnreadMessageId, gaps }),
		[messages, messageGroupingPeriod, firstUnreadMessageId, gaps],
	);
	const unreadMarkIndex = rows.findIndex(({ showUnreadDivider }) => showUnreadDivider);
	const chat = useChat();
	const matrixNotice = useMatrixNotice(chat);

	const isUnreadMarkVisible = useCallback(() => {
		if (unreadMarkIndex < 0) {
			return false;
		}
		const handle = virtualizerRef.current;
		if (!handle) {
			return false;
		}
		const markListIndex = leadingRows + unreadMarkIndex;
		const viewStartIndex = handle.findItemIndex(handle.scrollOffset);
		const viewEndIndex = handle.findItemIndex(handle.scrollOffset + handle.viewportSize);
		const minIndex = Math.min(viewStartIndex, viewEndIndex);
		const maxIndex = Math.max(viewStartIndex, viewEndIndex);
		const isVisible = markListIndex >= minIndex && markListIndex <= maxIndex;
		return isVisible;
	}, [leadingRows, unreadMarkIndex]);

	useEffect(() => {
		if (chat) {
			chat.readStateManager.setIsUnreadMarkVisibleCallback(isUnreadMarkVisible);
		}
	}, [chat, isUnreadMarkVisible]);

	const getTopVisibleMessage = useCallback((): IMessage | undefined => {
		const handle = virtualizerRef.current;
		if (!handle) {
			return undefined;
		}
		const viewportTopPadding = 21; // TODO: we should derive this value from somewhere else.
		return messages[handle.findItemIndex(handle.scrollOffset - viewportTopPadding) - leadingRows];
	}, [messages, leadingRows]);

	const updateTopVisibleMessage = useDebouncedCallback(
		() => {
			const topMessage = getTopVisibleMessage();
			if (!topMessage) {
				setUnreadCount(0);
				return;
			}
			setLastMessageDate(topMessage.ts);
		},
		300,
		[getTopVisibleMessage, setUnreadCount, setLastMessageDate],
	);

	// The unread bubble must be counted even when the list settles without the user scrolling.
	useEffect(() => {
		updateTopVisibleMessage();
	}, [messages, firstUnreadMessageId, updateTopVisibleMessage]);

	return (
		<MessageListProvider>
			<SelectedMessagesProvider>
				<VList
					ref={virtualizerRef}
					shift={shift}
					style={{ height: '100%' }}
					aria-label={t('Message_list')}
					aria-busy={isLoadingMoreMessages}
					role='list'
					className='messages-list'
					keepMounted={keepMountedMessages}
					cache={initialCacheRef.current}
					onScroll={(offset: number) => {
						updateIsAtBottom(offset);
						storeScrollPosition();
						debouncedClearNewMessagesOnScroll();

						updateTopVisibleMessage();
						handleDateScroll(getTopVisibleMessage(), offset);
						debouncedMessageRead();
					}}
				>
					{canPreview ? (
						<>
							{hasMorePreviousMessages ? (
								<div className='load-more' role={showPageActions ? 'listitem' : 'presentation'}>
									{isLoadingMoreMessages && <LoadingMessagesIndicator />}
									{showPageActions && <MatrixHistoryPage rid={rid} direction='older' />}
								</div>
							) : (
								<div role='listitem'>
									<RoomForeword user={user} room={room} />
									{retentionPolicy?.isActive ? <RetentionPolicyWarning room={room} /> : null}
								</div>
							)}
						</>
					) : null}
					{rows.map(({ message, gap, sequential, newDay, showUnreadDivider, system, visible }) => (
						<Fragment key={message._id}>
							<MessageListItem
								message={visibleMatrixRevision(message, matrixNotice)}
								gap={gap}
								newDay={newDay}
								showUnreadDivider={showUnreadDivider}
								showUserAvatar={showUserAvatar}
								sequential={sequential}
								visible={visible}
								unread={!!subscription?.tunread?.includes(message._id)}
								mention={!!subscription?.tunreadUser?.includes(message._id)}
								all={!!subscription?.tunreadGroup?.includes(message._id)}
								ignoredUser={!!subscription?.ignored?.includes(message.u._id)}
								system={system}
							/>
						</Fragment>
					))}
					{outboxRows.map(({ message, delivery }, index) => {
						const previous = outboxRows[index - 1]?.message ?? source.at(-1);
						return (
							<MessageListItem
								key={message._id}
								message={message}
								delivery={delivery}
								newDay={isMessageNewDay(message, previous)}
								showUnreadDivider={false}
								showUserAvatar={showUserAvatar}
								sequential={previous?.u._id === message.u._id && isMessageSequential(message, previous, messageGroupingPeriod)}
								visible
								unread={false}
								mention={false}
								all={false}
								ignoredUser={false}
								system={false}
							/>
						);
					})}
					{canPreview && !hasMoreNextMessages && room.t === 'd' && room.federated && subscription && !subscription.status && (
						<Suspense key={`verification:${rid}`} fallback={null}>
							<MatrixVerificationRequest room={room} subscription={subscription} />
						</Suspense>
					)}
					{hasMoreNextMessages ? (
						<div className='load-more' role={showPageActions ? 'listitem' : 'presentation'}>
							{isLoadingMoreMessages && <LoadingMessagesIndicator />}
							{showPageActions && <MatrixHistoryPage rid={rid} direction='newer' />}
						</div>
					) : null}
				</VList>
			</SelectedMessagesProvider>
		</MessageListProvider>
	);
};
