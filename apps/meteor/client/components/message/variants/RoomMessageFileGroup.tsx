import type { IMessage } from '@rocket.chat/core-typings';
import { CheckBox, Message, MessageContainer, MessageLeftContainer } from '@rocket.chat/fuselage';
import { MessageAvatar } from '@rocket.chat/ui-avatar';
import { useUserCard, useUserId } from '@rocket.chat/ui-contexts';
import type { KeyboardEvent } from 'react';
import { memo } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useTranslation } from 'react-i18next';

import { useIsMessageHighlight } from '../../../views/room/MessageList/contexts/MessageHighlightContext';
import {
	useCountSelected,
	useIsSelectedMessages,
	useIsSelecting,
	useToggleSelectMessages,
} from '../../../views/room/MessageList/contexts/SelectedMessagesContext';
import Emoji from '../../Emoji';
import MessageContentFallback from '../MessageContentFallback';
import MessageHeader from '../MessageHeader';
import MessageToolbarHolder from '../MessageToolbarHolder';
import StatusIndicators from '../StatusIndicators';
import RoomMessageFileGroupContent from './room/RoomMessageFileGroupContent';
import { useMessageListReadReceipts } from '../list/MessageListContext';
import { messageToolbarScope } from '../toolbar/MessageToolbarReveal';

type RoomMessageFileGroupProps = {
	messages: IMessage[];
	showUserAvatar: boolean;
	sequential: boolean;
	unread: boolean;
};

const RoomMessageFileGroup = ({ messages, showUserAvatar, sequential, unread }: RoomMessageFileGroupProps) => {
	const { t } = useTranslation();
	const [message] = messages;
	const lastMessage = messages[messages.length - 1];
	const uid = useUserId();
	const editing = useIsMessageHighlight(message._id);
	const { openUserCard, openUserInfo } = useUserCard();
	const { enabled: readReceiptEnabled } = useMessageListReadReceipts();

	const ids = messages.map(({ _id }) => _id);
	const selecting = useIsSelecting();
	const selected = useIsSelectedMessages(ids);
	const toggleSelected = useToggleSelectMessages(ids);

	useCountSelected();

	const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
		if (!selecting) return;

		if (!(e.code === 'Space' || e.code === 'Enter')) return;

		e.preventDefault();
		toggleSelected();
	};

	const labelledBy = [
		...(sequential ? [] : [`${message._id}-displayName`, `${message._id}-time`]),
		...(message.msg ? [`${message._id}-content`] : []),
		`${message._id}-file-group`,
		...(readReceiptEnabled ? [`${lastMessage._id}-read-status`] : []),
	].join(' ');

	return (
		<Message
			id={message._id}
			role='listitem'
			tabIndex={0}
			aria-roledescription={t('message')}
			aria-labelledby={labelledBy}
			onClick={selecting ? toggleSelected : undefined}
			onKeyDown={handleKeyDown}
			isSelected={selected}
			isEditing={editing}
			sequential={sequential}
			data-id={message._id}
			data-mid={message._id}
			data-unread={unread}
			data-sequential={sequential}
			data-own={message.u._id === uid}
			className={messageToolbarScope}
		>
			<MessageLeftContainer>
				{!sequential && message.u.username && !selecting && showUserAvatar && (
					<MessageAvatar
						emoji={message.emoji ? <Emoji emojiHandle={message.emoji} fillContainer /> : undefined}
						avatarUrl={message.avatar}
						username={message.u.username}
						title=''
						size='x36'
						onMouseEnter={(e) => openUserCard(e, message.u.username)}
						onClick={(e) => {
							e.stopPropagation();
							openUserInfo(message.u.username);
						}}
						style={{ cursor: 'pointer' }}
						// Redundant pointer-only shortcut for the accessible name button next to it
						aria-hidden='true'
					/>
				)}
				{selecting && (
					<CheckBox
						checked={selected}
						onChange={toggleSelected}
						aria-label={t('Select_files_from_user', { count: messages.length, username: message.u.name || message.u.username })}
					/>
				)}
				{sequential && <StatusIndicators message={message} />}
			</MessageLeftContainer>
			<MessageContainer>
				{!sequential && <MessageHeader message={message} />}
				<ErrorBoundary fallback={<MessageContentFallback id={`${message._id}-file-group`} />} resetKeys={[messages]}>
					<RoomMessageFileGroupContent messages={messages} />
				</ErrorBoundary>
			</MessageContainer>
			{!selecting && <MessageToolbarHolder message={message} />}
		</Message>
	);
};

export default memo(RoomMessageFileGroup);
