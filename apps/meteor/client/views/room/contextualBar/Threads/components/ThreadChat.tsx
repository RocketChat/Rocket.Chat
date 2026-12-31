import type { IMessage, IThreadMainMessage } from '@rocket.chat/core-typings';
import { isEditedMessage, isThreadMainMessage } from '@rocket.chat/core-typings';
import { CheckBox, Label } from '@rocket.chat/fuselage';
import { clientCallbacks, ContextualbarContent } from '@rocket.chat/ui-client';
import { useEndpoint, useUserPreference, useRoomToolbox } from '@rocket.chat/ui-contexts';
import type { ComponentProps } from 'react';
import { useState, useEffect, useCallback, useId, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import DropTargetOverlay from '../../../body/DropTargetOverlay';
import { useFileUploadDropTarget } from '../../../body/hooks/useFileUploadDropTarget';
import ComposerContainer from '../../../composer/ComposerContainer';
import RoomComposer from '../../../composer/RoomComposer/RoomComposer';
import { useChat } from '../../../contexts/ChatContext';
import { useRoom, useRoomSubscription } from '../../../contexts/RoomContext';
import MessageListErrorBoundary from '../../../MessageList/MessageListErrorBoundary';
import { DateListProvider } from '../../../providers/DateListProvider';
import ThreadChatSection from '../layout/ThreadChatSection';
import ThreadComposerOption from '../layout/ThreadComposerOption';
import ThreadMessageList from './ThreadMessageList';

export type ThreadChatProps = {
	mainMessage: IThreadMainMessage;
	/**
	 * What Escape on an empty composer does, for a caller where closing the room's thread tab is not it — the
	 * conference window has a toolbox, but nothing in it that this thread is a tab of.
	 */
	onEscape?: () => void;
} & Omit<ComponentProps<typeof ContextualbarContent>, 'children'>;

const ThreadChat = ({ mainMessage, onEscape, ...boxProps }: ThreadChatProps) => {
	const chat = useChat();

	if (!chat) {
		throw new Error('No ChatContext provided');
	}
	const isEditing = useSyncExternalStore(
		(callback) => chat.composer?.editing.subscribe(callback) ?? (() => undefined),
		() => chat.composer?.editing.get() ?? false,
	);

	const sendToChannelPreference = useUserPreference<'always' | 'never' | 'default'>('alsoSendThreadToChannel');

	const [sendToChannel, setSendToChannel] = useState(() => {
		switch (sendToChannelPreference) {
			case 'always':
				return true;
			case 'never':
				return false;
			default:
				return !mainMessage.tcount;
		}
	});

	const handleSend = useCallback((): void => {
		if (sendToChannelPreference === 'default') {
			setSendToChannel(false);
		}
	}, [sendToChannelPreference]);

	const { closeTab } = useRoomToolbox();
	const handleComposerEscape = onEscape ?? closeTab;

	const [fileUploadTriggerProps, fileUploadOverlayProps] = useFileUploadDropTarget();

	const handleNavigateToPreviousMessage = useCallback((): void => {
		chat?.messageEditing.toPreviousMessage();
	}, [chat?.messageEditing]);

	const handleNavigateToNextMessage = useCallback((): void => {
		chat?.messageEditing.toNextMessage();
	}, [chat?.messageEditing]);

	const room = useRoom();
	const readThread = useEndpoint('POST', '/v1/chat.readThread');
	useEffect(() => {
		clientCallbacks.add(
			'streamNewMessage',
			(msg: IMessage) => {
				if (room._id !== msg.rid || isEditedMessage(msg) || msg.tmid !== mainMessage._id) {
					return;
				}

				void Promise.resolve(readThread({ tmid: mainMessage._id })).catch(() => undefined);
			},
			clientCallbacks.priority.MEDIUM,
			`thread-${room._id}`,
		);

		return () => {
			clientCallbacks.remove('streamNewMessage', `thread-${room._id}`);
		};
	}, [mainMessage._id, readThread, room._id]);

	const subscription = useRoomSubscription();
	const sendToChannelID = useId();
	const { t } = useTranslation();

	const [shouldJumpToBottom, setShouldJumpToBottom] = useState(true);

	return (
		<ContextualbarContent flush {...boxProps}>
			<DateListProvider>
				<ThreadChatSection onDragEnter={fileUploadTriggerProps.onDragEnter} onDragLeave={fileUploadTriggerProps.onDragLeave}>
					<DropTargetOverlay {...fileUploadOverlayProps} />
					<MessageListErrorBoundary>
						<ThreadMessageList
							mainMessage={mainMessage}
							shouldJumpToBottom={shouldJumpToBottom}
							setShouldJumpToBottom={setShouldJumpToBottom}
						/>
					</MessageListErrorBoundary>

					<RoomComposer aria-label={t('Thread_composer')}>
						<ComposerContainer
							tmid={mainMessage._id}
							threadExists={isThreadMainMessage(mainMessage)}
							subscription={subscription}
							onSend={handleSend}
							onEscape={handleComposerEscape}
							onNavigateToPreviousMessage={handleNavigateToPreviousMessage}
							onNavigateToNextMessage={handleNavigateToNextMessage}
							tshow={sendToChannel}
						>
							<ThreadComposerOption>
								<CheckBox
									id={sendToChannelID}
									checked={sendToChannel}
									onChange={() => setSendToChannel((checked) => !checked)}
									name='alsoSendThreadToChannel'
									disabled={isEditing}
								/>
								<Label htmlFor={sendToChannelID}>{t('Also_send_to_channel')}</Label>
							</ThreadComposerOption>
						</ComposerContainer>
					</RoomComposer>
				</ThreadChatSection>
			</DateListProvider>
		</ContextualbarContent>
	);
};

export default ThreadChat;
