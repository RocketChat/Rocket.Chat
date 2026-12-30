import { FocusScope } from '@react-aria/focus';
import { isInviteSubscription } from '@rocket.chat/core-typings';
import { ContextualbarSkeleton, GenericError } from '@rocket.chat/ui-client';
import { useRoomToolbox, useUserId } from '@rocket.chat/ui-contexts';
import { useMediaCallOpenRoomTracker } from '@rocket.chat/ui-voip';
import { createElement, lazy, memo, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import ReportableErrorBoundary from '../../components/ErrorReport/ReportableErrorBoundary';
import MediaCallRoom from './body/MediaCallRoom';
import RoomBody from './body/RoomBody';
import ClassificationBanner from './ClassificationBanner';
import { useRoom, useRoomSubscription } from './contexts/RoomContext';
import RoomE2EESetup from './E2EESetup/RoomE2EESetup';
import Header from './Header';
import { useAppsContextualBar } from './hooks/useAppsContextualBar';
import { useShouldDisplayE2EESetup } from './hooks/useShouldDisplayE2EESetup';
import RoomLayout from './layout/RoomLayout';
import MatrixRecoveryPrompt from './MatrixRecoveryPrompt';
import MessageHighlightProvider from './MessageList/providers/MessageHighlightProvider';
import ChatProvider from './providers/ChatProvider';
import { DateListProvider } from './providers/DateListProvider';
import { SelectedMessagesProvider } from './providers/SelectedMessagesProvider';
import RoomInvite from './RoomInvite';

const UiKitContextualBar = lazy(() => import('./contextualBar/uikit/UiKitContextualBar'));

const Room = () => {
	const { t } = useTranslation();
	const userId = useUserId();
	const room = useRoom();
	const subscription = useRoomSubscription();
	const toolbox = useRoomToolbox();
	const contextualBarView = useAppsContextualBar();
	const shouldDisplayE2EESetup = useShouldDisplayE2EESetup(room);
	const roomLabel =
		room.t === 'd' ? t('Conversation_with__roomName__', { roomName: room.name }) : t('Channel__roomName__', { roomName: room.name });

	useMediaCallOpenRoomTracker(room._id);

	if (subscription && isInviteSubscription(subscription)) {
		return (
			<FocusScope>
				<RoomInvite userId={userId} room={room} subscription={subscription} data-qa-rc-room={room._id} aria-label={roomLabel} />
			</FocusScope>
		);
	}

	const body = (
		<MediaCallRoom>
			<RoomBody />
		</MediaCallRoom>
	);
	const roomBody =
		subscription && room.federated && (room.t === 'd' || room.t === 'p') ? (
			<MatrixRecoveryPrompt room={room}>{body}</MatrixRecoveryPrompt>
		) : (
			body
		);

	return (
		<ChatProvider>
			<MessageHighlightProvider>
				<FocusScope>
					<DateListProvider>
						<RoomLayout
							data-qa-rc-room={room._id}
							aria-label={roomLabel}
							classificationBanner={<ClassificationBanner />}
							header={<Header room={room} />}
							body={shouldDisplayE2EESetup ? <RoomE2EESetup /> : roomBody}
							aside={
								(toolbox.tab?.tabComponent && (
									<ReportableErrorBoundary
										fallbackRender={({ error, componentStack }) => (
											<GenericError icon='circle-exclamation' errorReport={{ error, componentStack }} />
										)}
									>
										<SelectedMessagesProvider>
											<Suspense fallback={<ContextualbarSkeleton />}>{createElement(toolbox.tab.tabComponent)}</Suspense>
										</SelectedMessagesProvider>
									</ReportableErrorBoundary>
								)) ||
								(contextualBarView && (
									// TODO: improve fallback handling
									<ReportableErrorBoundary
										fallbackRender={({ error, componentStack }) => (
											<GenericError icon='circle-exclamation' errorReport={{ error, componentStack }} />
										)}
									>
										<SelectedMessagesProvider>
											<Suspense fallback={<ContextualbarSkeleton />}>
												<UiKitContextualBar key={contextualBarView.id} initialView={contextualBarView} />
											</Suspense>
										</SelectedMessagesProvider>
									</ReportableErrorBoundary>
								))
							}
						/>
					</DateListProvider>
				</FocusScope>
			</MessageHighlightProvider>
		</ChatProvider>
	);
};

export default memo(Room);
