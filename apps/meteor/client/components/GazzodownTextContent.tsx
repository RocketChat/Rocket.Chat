import type { IRoom } from '@rocket.chat/core-typings';
import type { UserMention } from '@rocket.chat/gazzodown';
import { MarkupInteractionContext } from '@rocket.chat/gazzodown';
import { escapeRegExp } from '@rocket.chat/tools';
import type { ReactNode } from 'react';
import { useCallback, useMemo } from 'react';

import { normalizeUsername } from '../../lib/utils/normalizeUsername';
import { detectEmoji } from '../lib/utils/detectEmoji';
import { useMarkupPreferences } from './MarkupPreferencesProvider';

export type GazzodownTextContentProps = {
	children: ReactNode;
	mentions?: {
		type?: 'user' | 'team';
		_id: string;
		username?: string;
		name?: string;
	}[];
	channels?: Pick<IRoom, '_id' | 'name'>[];
	searchText?: string;
};

const GazzodownTextContent = ({ mentions, channels, searchText, children }: GazzodownTextContentProps) => {
	const {
		userLanguage,
		highlightRegex,
		convertAsciiToEmoji,
		useEmoji,
		useRealName,
		isMobile,
		ownUserId,
		showMentionSymbol,
		searchTextIsRegExp,
		onUserMentionClick,
		onUserMentionHover,
		onChannelMentionClick,
	} = useMarkupPreferences();

	const markRegex = useMemo(() => {
		if (!searchText) {
			return;
		}

		try {
			const pattern = searchTextIsRegExp ? searchText : escapeRegExp(searchText);
			const [, source = pattern, flags = 'i'] = /^\/(.+)\/([imxs]*)$/.exec(searchText.trim()) ?? [];
			const regex = new RegExp(`(?:${source})(?![^<]*>)`, `g${flags.replace(/x/g, '')}`);
			return (): RegExp => regex;
		} catch {
			return undefined;
		}
	}, [searchText, searchTextIsRegExp]);

	const resolveUserMention = useCallback(
		(mention: string) => {
			if (mention === 'all' || mention === 'here') {
				return undefined;
			}

			const filterUser = ({ username, type }: UserMention) => {
				if (!username || type === 'team') return false;
				return normalizeUsername(username) === normalizeUsername(mention);
			};
			const filterTeam = ({ name, type }: UserMention) => type === 'team' && name === mention;

			return mentions?.find((mention) => filterUser(mention) || filterTeam(mention));
		},
		[mentions],
	);

	const resolveChannelMention = useCallback((mention: string) => channels?.find(({ name }) => name === mention), [channels]);

	const value = useMemo(
		() => ({
			detectEmoji,
			highlightRegex,
			markRegex,
			resolveUserMention,
			onUserMentionClick,
			onUserMentionHover,
			resolveChannelMention,
			onChannelMentionClick,
			convertAsciiToEmoji,
			useEmoji,
			useRealName,
			isMobile,
			ownUserId,
			showMentionSymbol,
			language: userLanguage,
		}),
		[
			highlightRegex,
			markRegex,
			resolveUserMention,
			onUserMentionClick,
			onUserMentionHover,
			resolveChannelMention,
			onChannelMentionClick,
			convertAsciiToEmoji,
			useEmoji,
			useRealName,
			isMobile,
			ownUserId,
			showMentionSymbol,
			userLanguage,
		],
	);

	return <MarkupInteractionContext.Provider value={value}>{children}</MarkupInteractionContext.Provider>;
};

export default GazzodownTextContent;
