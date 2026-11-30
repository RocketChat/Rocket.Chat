import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import type { TFunction } from 'i18next';

const getUnreadTitle = (
	{
		mentions,
		threads,
		groupMentions,
		plainUnread,
	}: {
		mentions: number;
		threads: number;
		groupMentions: number;
		plainUnread: number;
	},
	t: TFunction,
) => {
	const title = [] as string[];
	if (mentions) {
		title.push(t('mentions_counter', { count: mentions }));
	}
	if (threads) {
		title.push(t('threads_counter', { count: threads }));
	}
	if (groupMentions) {
		title.push(t('group_mentions_counter', { count: groupMentions }));
	}
	if (plainUnread > 0) {
		title.push(t('unread_messages_counter', { count: plainUnread }));
	}

	return title.join(', ');
};

export type UnreadData = Pick<
	SubscriptionWithRoom,
	'alert' | 'userMentions' | 'unread' | 'tunread' | 'tunreadUser' | 'groupMentions' | 'hideMentionStatus' | 'hideUnreadStatus'
>;

export const getSubscriptionUnreadData = (
	{ userMentions, tunreadUser, tunread, unread, groupMentions, hideMentionStatus, hideUnreadStatus, alert }: UnreadData,
	t: TFunction,
) => {
	const unreadCount = {
		mentions: userMentions + (tunreadUser?.length || 0),
		threads: tunread?.length || 0,
		groupMentions,
		total: unread + (tunread?.length || 0),
		// `unread` never includes thread-origin messages, and in the common case it's incremented
		// alongside userMentions/groupMentions. Some notification settings (e.g. group_mentions_only
		// on a channel) can bump userMentions without bumping unread — that only pushes this value
		// to <= 0, which the `> 0` check below already handles safely.
		plainUnread: unread - userMentions - groupMentions,
	};

	const unreadTitle = getUnreadTitle(unreadCount, t);

	const unreadVariant: 'primary' | 'warning' | 'danger' | 'secondary' =
		(unreadCount.mentions && 'danger') || (unreadCount.threads && 'primary') || (unreadCount.groupMentions && 'warning') || 'secondary';

	const showUnread =
		(!hideUnreadStatus || (!hideMentionStatus && (Boolean(unreadCount.mentions) || Boolean(unreadCount.groupMentions)))) &&
		Boolean(unreadCount.total);

	const highlightUnread = Boolean(!hideUnreadStatus && (alert || unread));

	return { unreadTitle, unreadVariant, showUnread, unreadCount, highlightUnread };
};
