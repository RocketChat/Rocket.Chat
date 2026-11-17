import { useLocalStorage } from '@rocket.chat/fuselage-hooks';
import type { ChannelMention, UserMention } from '@rocket.chat/gazzodown';
import { escapeRegExp } from '@rocket.chat/tools';
import { useEmbeddedLayout } from '@rocket.chat/ui-client';
import { useLayout, useRouter, useSetting, useUserPreference, useUserId, useUserCard } from '@rocket.chat/ui-contexts';
import type { UIEvent, ReactNode } from 'react';
import { createContext, useCallback, useContext, useMemo } from 'react';

import { fireGlobalEvent } from '../lib/utils/fireGlobalEvent';
import { useGoToRoom } from '../views/room/hooks/useGoToRoom';
import { useMessageListHighlights, useMessageListShowRealName } from './message/list/MessageListContext';

export type MarkupPreferences = {
	userLanguage: string;
	highlightRegex?: () => RegExp;
	convertAsciiToEmoji?: boolean;
	useEmoji?: boolean;
	useRealName: boolean;
	isMobile: boolean;
	ownUserId?: string | null;
	showMentionSymbol: boolean;
	searchTextIsRegExp?: boolean;
	onUserMentionClick: (mention: UserMention) => ((event: UIEvent) => void) | undefined;
	onUserMentionHover: (mention: UserMention) => ((event: UIEvent) => void) | undefined;
	onChannelMentionClick: (channel: ChannelMention) => (event: UIEvent) => void;
};

export const MarkupPreferencesContext = createContext<MarkupPreferences | undefined>(undefined);

export const useMarkupPreferences = (): MarkupPreferences => {
	const preferences = useContext(MarkupPreferencesContext);

	if (!preferences) {
		throw new Error('useMarkupPreferences must be used within a MarkupPreferencesProvider');
	}

	return preferences;
};

/** Resolves the message markup preferences once so the messages below it share a single set of subscriptions. */
const MarkupPreferencesProvider = ({ children }: { children: ReactNode }) => {
	const [userLanguage] = useLocalStorage('userLanguage', 'en');

	const highlights = useMessageListHighlights();
	const { openUserCard, openUserInfo } = useUserCard();

	const highlightRegex = useMemo(() => {
		if (!highlights?.length) {
			return;
		}

		// Due to unnecessary escaping in escapeRegExp, we need to remove the escape character for the following characters: - = ! :
		// This is necessary because it was crashing the client due to Invalid regular expression error.
		const alternatives = highlights.map(({ highlight }) => escapeRegExp(highlight).replace(/\\([-=!:])/g, '$1')).join('|');
		const expression = `(?<=^|[\\p{P}\\p{Z}])(${alternatives})(?=$|[\\p{P}\\p{Z}])`;

		const regex = new RegExp(expression, 'gmiu');
		return (): RegExp => regex;
	}, [highlights]);

	const convertAsciiToEmoji = useUserPreference<boolean>('convertAsciiEmoji', true);
	const useEmoji = useUserPreference<boolean>('useEmojis', true);
	const useRealName = useMessageListShowRealName();
	const ownUserId = useUserId();
	const showMentionSymbol = Boolean(useUserPreference<boolean>('mentionsWithSymbol'));
	const searchTextIsRegExp = useSetting('Message_AlwaysSearchRegExp', false);

	const onUserMentionClick = useCallback(
		({ username }: UserMention) => {
			if (!username) {
				return;
			}

			return (event: UIEvent): void => {
				event.stopPropagation();
				openUserInfo(username);
			};
		},
		[openUserInfo],
	);

	const onUserMentionHover = useCallback(
		({ username }: UserMention) => {
			if (!username) {
				return;
			}

			return (event: UIEvent): void => {
				event.stopPropagation();
				openUserCard(event, username);
			};
		},
		[openUserCard],
	);

	const goToRoom = useGoToRoom();
	const { isMobile } = useLayout();
	const isEmbedded = useEmbeddedLayout();
	const router = useRouter();

	const onChannelMentionClick = useCallback(
		({ _id: rid }: ChannelMention) =>
			(event: UIEvent): void => {
				if (isEmbedded) {
					fireGlobalEvent('click-mention-link', {
						path: router.buildRoutePath({
							pattern: '/channel/:name/:tab?/:context?',
							params: { name: rid },
						}),
						channel: rid,
					});
				}

				event.stopPropagation();
				goToRoom(rid);
			},
		[router, isEmbedded, goToRoom],
	);

	const value = useMemo(
		() => ({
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
		}),
		[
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
		],
	);

	return <MarkupPreferencesContext.Provider value={value}>{children}</MarkupPreferencesContext.Provider>;
};

export default MarkupPreferencesProvider;
