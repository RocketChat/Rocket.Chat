import { MessageHighlight } from '@rocket.chat/fuselage';
import { useButtonPattern } from '@rocket.chat/fuselage-hooks';
import { memo, useContext, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { MarkupInteractionContext } from '../MarkupInteractionContext';

export type UserMentionElementProps = {
	mention: string;
};

const handleUserMention = (mention: string | undefined, withSymbol: boolean | undefined): string | undefined =>
	withSymbol ? `@${mention}` : mention;

const splitTrailingPeriods = (text: string): [name: string, periods: string] => {
	let end = text.length;
	while (text[end - 1] === '.') {
		end--;
	}
	return [text.slice(0, end), text.slice(end)];
};

const UserMentionElement = ({ mention: text }: UserMentionElementProps) => {
	const { t } = useTranslation();
	const { resolveUserMention, onUserMentionClick, onUserMentionHover, ownUserId, useRealName, showMentionSymbol } =
		useContext(MarkupInteractionContext);

	// Usernames may end with a period, so it only counts as the end of the sentence when nobody has that exact name
	const { mention, periods, resolved } = useMemo(() => {
		const exact = resolveUserMention?.(text);
		if (exact) {
			return { mention: text, periods: '', resolved: exact };
		}
		const [mention, periods] = splitTrailingPeriods(text);
		return { mention, periods, resolved: resolveUserMention?.(mention) };
	}, [text, resolveUserMention]);
	const handleClick = useMemo(() => (resolved ? onUserMentionClick?.(resolved) : undefined), [resolved, onUserMentionClick]);
	const handleMouseEnter = useMemo(() => (resolved ? onUserMentionHover?.(resolved) : undefined), [resolved, onUserMentionHover]);
	const buttonProps = useButtonPattern((e) => handleClick?.(e));

	if (mention === 'all') {
		return (
			<>
				<MessageHighlight title={t('Mentions_all_room_members')} variant='relevant'>
					{handleUserMention('all', showMentionSymbol)}
				</MessageHighlight>
				{periods}
			</>
		);
	}

	if (mention === 'here') {
		return (
			<>
				<MessageHighlight title={t('Mentions_online_room_members')} variant='relevant'>
					{handleUserMention('here', showMentionSymbol)}
				</MessageHighlight>
				{periods}
			</>
		);
	}

	if (!resolved) {
		return <>@{text}</>;
	}

	return (
		<>
			<MessageHighlight
				variant={resolved._id === ownUserId ? 'critical' : 'other'}
				clickable
				{...(handleClick && buttonProps)}
				onMouseEnter={handleMouseEnter}
				data-uid={resolved._id}
			>
				{handleUserMention((useRealName ? resolved.name : resolved.username) ?? mention, showMentionSymbol)}
			</MessageHighlight>
			{periods}
		</>
	);
};

export default memo(UserMentionElement);
