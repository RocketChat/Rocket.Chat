import type { IMessage } from '@rocket.chat/core-typings';
import { Message, MessageLeftContainer, MessageContainer, CheckBox } from '@rocket.chat/fuselage';
import { useToggle } from '@rocket.chat/fuselage-hooks';
import { MessageAvatar } from '@rocket.chat/ui-avatar';
import { useUserId, useUserCard } from '@rocket.chat/ui-contexts';
import type { ComponentProps, KeyboardEvent } from 'react';
import { memo } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useTranslation } from 'react-i18next';

import type { MessageActionContext } from '../../../lib/MessageAction';
import { useIsMessageHighlight } from '../../../views/room/MessageList/contexts/MessageHighlightContext';
import {
	useIsSelecting,
	useToggleSelectMessages,
	useIsSelectedMessages,
	useCountSelected,
} from '../../../views/room/MessageList/contexts/SelectedMessagesContext';
import Emoji from '../../Emoji';
import { getFileGroupId } from '../content/fileGroup/getFileGroupId';
import { getCheckboxLabel } from '../helpers/getCheckboxLabel';
import IgnoredContent from '../IgnoredContent';
import { useMessageListReadReceipts } from '../list/MessageListContext';
import MessageContentFallback from '../MessageContentFallback';
import MessageHeader from '../MessageHeader';
import MessageToolbarHolder from '../MessageToolbarHolder';
import StatusIndicators from '../StatusIndicators';
import { messageToolbarScope } from '../toolbar/MessageToolbarReveal';
import RoomMessageContent from './room/RoomMessageContent';

export type RoomMessageProps = {
	message: IMessage & { ignored?: boolean };
	/** The files sent with the message, when it is listed together with them. */
	files?: IMessage[];
	showUserAvatar: boolean;
	sequential: boolean;
	unread: boolean;
	mention: boolean;
	all: boolean;
	context?: MessageActionContext;
	ignoredUser?: boolean;
	searchText?: string;
} & ComponentProps<typeof Message>;

const getAriaLabelledBy = ({
	readReceiptEnabled,
	messageId,
	sequential,
	hasFileGroup,
}: {
	readReceiptEnabled: boolean;
	messageId: string;
	sequential: boolean;
	hasFileGroup: boolean;
}) => {
	const labels: string[] = [];

	if (!sequential) {
		labels.push(`${messageId}-displayName`, `${messageId}-time`);
	}

	labels.push(`${messageId}-content`);

	if (hasFileGroup) {
		labels.push(getFileGroupId(messageId));
	}

	if (readReceiptEnabled) {
		labels.push(`${messageId}-read-status`);
	}

	return labels.join(' ');
};

const RoomMessage = ({
	message,
	files,
	showUserAvatar,
	sequential,
	all,
	mention,
	unread,
	context,
	ignoredUser,
	searchText,
	...props
}: RoomMessageProps) => {
	const { t } = useTranslation();
	const uid = useUserId();
	const editing = useIsMessageHighlight(message._id);
	const [displayIgnoredMessage, toggleDisplayIgnoredMessage] = useToggle(false);
	const ignored = (ignoredUser || message.ignored) && !displayIgnoredMessage;
	const { openUserCard, openUserInfo } = useUserCard();

	const selecting = useIsSelecting();

	const ids = [message, ...(files ?? [])].map(({ _id }) => _id);
	const toggleSelected = useToggleSelectMessages(ids);
	const selected = useIsSelectedMessages(ids);

	const { enabled: readReceiptEnabled } = useMessageListReadReceipts();

	useCountSelected();

	const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
		if (!selecting) return;

		if (!(e.code === 'Space' || e.code === 'Enter')) return;

		e.preventDefault();
		toggleSelected();
	};

	const checkboxLabel =
		files?.length && !message.msg
			? t('Select_files_from_user', { count: files.length, username: message.u.name || message.u.username })
			: getCheckboxLabel(message, t);

	return (
		<Message
			id={message._id}
			role='listitem'
			tabIndex={0}
			aria-roledescription={t('message')}
			aria-labelledby={getAriaLabelledBy({
				readReceiptEnabled,
				messageId: message._id,
				sequential,
				hasFileGroup: !!message.mediaGroupType,
			})}
			onClick={selecting ? toggleSelected : undefined}
			onKeyDown={handleKeyDown}
			isSelected={selected}
			isEditing={editing}
			isPending={message.temp}
			sequential={sequential}
			data-id={message._id}
			data-mid={message._id}
			data-unread={unread}
			data-sequential={sequential}
			data-own={message.u._id === uid}
			aria-busy={message.temp}
			{...props}
			className={props.className ? `${messageToolbarScope} ${props.className}` : messageToolbarScope}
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
						// Redundant pointer-only shortcut for the accessible name button next to it
						aria-hidden='true'
					/>
				)}
				{selecting && <CheckBox checked={selected} onChange={toggleSelected} aria-label={checkboxLabel} />}
				{sequential && <StatusIndicators message={message} />}
			</MessageLeftContainer>
			<MessageContainer>
				{!sequential && <MessageHeader message={message} />}
				{ignored ? (
					<IgnoredContent messageId={message._id} onShowMessageIgnored={toggleDisplayIgnoredMessage} />
				) : (
					<ErrorBoundary fallback={<MessageContentFallback id={`${message._id}-content`} />} resetKeys={[message, files]}>
						<RoomMessageContent message={message} files={files} unread={unread} mention={mention} all={all} searchText={searchText} />
					</ErrorBoundary>
				)}
			</MessageContainer>
			{!message.private && message?.e2e !== 'pending' && !selecting && <MessageToolbarHolder message={message} context={context} />}
		</Message>
	);
};

export default memo(RoomMessage);
