import { type IMessage, type IThreadMessage, type IThreadMainMessage, isVideoConfMessage } from '@rocket.chat/core-typings';
import { Message, MessageLeftContainer, MessageContainer } from '@rocket.chat/fuselage';
import { useToggle } from '@rocket.chat/fuselage-hooks';
import { MessageAvatar } from '@rocket.chat/ui-avatar';
import { useUserId, useUserCard } from '@rocket.chat/ui-contexts';
import { memo, useMemo } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useTranslation } from 'react-i18next';

import { toDisplayMessage } from '../../../lib/e2ee/toDisplayMessage';
import type { MessageActionContext } from '../../../lib/MessageAction';
import { useIsMessageHighlight } from '../../../views/room/MessageList/contexts/MessageHighlightContext';
import Emoji from '../../Emoji';
import IgnoredContent from '../IgnoredContent';
import MessageContentFallback from '../MessageContentFallback';
import MessageDelivery, { type MessageDeliveryState } from '../MessageDelivery';
import MessageHeader from '../MessageHeader';
import MessageToolbarHolder from '../MessageToolbarHolder';
import StatusIndicators from '../StatusIndicators';
import { messageToolbarScope } from '../toolbar/MessageToolbarReveal';
import ThreadMessageContent from './thread/ThreadMessageContent';

export type ThreadMessageProps = {
	message: IThreadMessage | IThreadMainMessage;
	unread: boolean;
	sequential: boolean;
	showUserAvatar: boolean;
	ignoredUser?: boolean;
	/** Only for a message that has not been sent, which has no actions. */
	delivery?: MessageDeliveryState;
};

const ThreadMessage = ({ message, sequential, unread, showUserAvatar, ignoredUser, delivery }: ThreadMessageProps) => {
	const { t } = useTranslation();
	const uid = useUserId();
	const display = useMemo(() => toDisplayMessage<IMessage>(message), [message]);
	const editing = useIsMessageHighlight(message._id);
	const [displayIgnoredMessage, toggleDisplayIgnoredMessage] = useToggle(false);
	const ignored = ignoredUser && !displayIgnoredMessage;
	const { openUserCard, openUserInfo } = useUserCard();

	// Checks if is videoconf message to limit toolbox actions
	const messageContext: MessageActionContext = isVideoConfMessage(message) ? 'videoconf-threads' : 'threads';

	return (
		<Message
			className={messageToolbarScope}
			role='listitem'
			aria-roledescription={t('thread_message')}
			tabIndex={0}
			id={message._id}
			isEditing={editing}
			isPending={message.temp}
			sequential={sequential}
			data-id={message._id}
			data-mid={message._id}
			data-unread={unread}
			data-sequential={sequential}
			data-own={message.u._id === uid}
			aria-busy={message.temp}
		>
			<MessageLeftContainer>
				{!sequential && message.u.username && showUserAvatar && (
					<MessageAvatar
						emoji={display.emoji ? <Emoji emojiHandle={display.emoji} fillContainer /> : undefined}
						avatarUrl={display.avatar}
						username={message.u.username}
						title=''
						size='x36'
						onMouseEnter={(e) => openUserCard(e, message.u.username)}
						onClick={() => openUserInfo(message.u.username)}
						// Redundant pointer-only shortcut for the accessible name button next to it
						aria-hidden='true'
					/>
				)}
				{sequential && <StatusIndicators message={message} />}
			</MessageLeftContainer>

			<MessageContainer>
				{!sequential && <MessageHeader message={display} />}

				{ignored ? (
					<IgnoredContent messageId={message._id} onShowMessageIgnored={toggleDisplayIgnoredMessage} />
				) : (
					<ErrorBoundary fallback={<MessageContentFallback />} resetKeys={[message]}>
						<ThreadMessageContent message={message} />
					</ErrorBoundary>
				)}
				{delivery && <MessageDelivery delivery={delivery} />}
			</MessageContainer>
			{!message.private && !delivery && <MessageToolbarHolder message={message} context={messageContext} />}
		</Message>
	);
};

export default memo(ThreadMessage);
