import { MAX_SOURCE_MESSAGE_LENGTH } from '@rocket.chat/ai-search';
import type { IRoom } from '@rocket.chat/core-typings';
import type { Icon } from '@rocket.chat/fuselage';
import {
	Message,
	MessageBody,
	MessageContainer,
	MessageContainerFixed,
	MessageHeader,
	MessageLeftContainer,
	MessageName,
	MessageRole,
	MessageTimestamp,
	MessageUsername,
	MessageNameContainer,
} from '@rocket.chat/fuselage';
import type { AISearchResult } from '@rocket.chat/rest-typings';
import { MessageAvatar } from '@rocket.chat/ui-avatar';
import { useUserPreference, useLayout } from '@rocket.chat/ui-contexts';
import type { ComponentProps, ReactElement } from 'react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import SearchSourceItem from './layout/SearchSourceItem';
import SearchSourceItemOverlay from './layout/SearchSourceItemOverlay';
import SearchSourceRoom from './layout/SearchSourceRoom';
import MarkdownText from '../../components/MarkdownText';
import { roomCoordinator } from '../../lib/rooms/roomCoordinator';

const formatMessageTime = (ts: string | undefined): string => {
	if (!ts) {
		return '';
	}

	const date = new Date(ts);
	if (Number.isNaN(date.getTime())) {
		return '';
	}

	return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const getMessageHref = (item: AISearchResult): string | undefined => {
	const { room } = item;
	if (!room) {
		return undefined;
	}

	const href = roomCoordinator.getRouteLink(room.t, {
		rid: room._id || item.rid,
		name: room.name,
	});

	return href ? `${href}?msg=${encodeURIComponent(item.msgId || item._id)}` : undefined;
};

const trimSourceMessage = (text: string): string =>
	text.length > MAX_SOURCE_MESSAGE_LENGTH ? `${text.slice(0, MAX_SOURCE_MESSAGE_LENGTH).trimEnd()}...` : text;

const getRoomIcon = (roomType: IRoom['t'] | undefined): ComponentProps<typeof Icon>['name'] => {
	if (roomType === 'd') {
		return 'at';
	}

	if (roomType === 'p') {
		return 'lock';
	}

	return 'hash';
};

export type SearchSourceResultProps = {
	item: AISearchResult;
};

const SearchSourceResult = ({ item }: SearchSourceResultProps): ReactElement => {
	const { t } = useTranslation();
	const roomLabel = item.room?.fname || item.room?.name;
	const href = getMessageHref(item);
	const messageLinkRef = useRef<HTMLAnchorElement>(null);
	const username = item.u?.username || item.u?.name || t('Unknown_User');
	const displayName = item.u?.name || username;
	const messageTime = formatMessageTime(item.ts);
	const relevanceScore = typeof item.score === 'number' ? Math.max(0, Math.min(100, Math.round(item.score * 100))) : undefined;
	const { isMobile } = useLayout();
	const showUsername = Boolean(!useUserPreference<boolean>('hideUsernames') && !isMobile);

	return (
		<SearchSourceItem href={href} linkLabel={t('Jump_to_message')} linkRef={messageLinkRef}>
			<Message clickable={Boolean(href)}>
				<MessageLeftContainer>
					<MessageAvatar username={username} size='x36' />
				</MessageLeftContainer>
				<MessageContainer>
					<MessageHeader>
						<MessageNameContainer>
							<MessageName title={displayName}>{displayName}</MessageName>
							{showUsername && item.u?.username && (
								<>
									{' '}
									<MessageUsername>@{item.u.username}</MessageUsername>
								</>
							)}
						</MessageNameContainer>
						{roomLabel && (
							<MessageRole>
								<SearchSourceRoom icon={getRoomIcon(item.room?.t)}>{roomLabel}</SearchSourceRoom>
							</MessageRole>
						)}
						{messageTime && <MessageTimestamp title={item.ts}>{messageTime}</MessageTimestamp>}
					</MessageHeader>
					<MessageBody>
						<MarkdownText
							content={trimSourceMessage(item.text || t('Intelligent_Search_Result'))}
							variant='inline'
							parseEmoji
							wordBreak='break-word'
						/>
					</MessageBody>
				</MessageContainer>
				{typeof relevanceScore === 'number' && (
					<MessageContainerFixed>
						<SearchSourceItemOverlay onClick={() => messageLinkRef.current?.click()}>
							<MessageRole title={t('Semantic_match_score')}>{relevanceScore}%</MessageRole>
						</SearchSourceItemOverlay>
					</MessageContainerFixed>
				)}
			</Message>
		</SearchSourceItem>
	);
};

export default SearchSourceResult;
