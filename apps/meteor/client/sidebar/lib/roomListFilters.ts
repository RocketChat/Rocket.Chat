import type { Keys as IconName } from '@rocket.chat/icons';
import type { SubscriptionWithRoom, TranslationKey } from '@rocket.chat/ui-contexts';

import { isUnreadRoom } from './unreadRooms';
import { getSubscriptionDraft } from '../../lib/utils/getSubscriptionDraft';

/** What the pills over the room list narrow it down to, in the order they are shown. */
export const ROOM_LIST_FILTERS = ['unread', 'mentions', 'drafts'] as const;

export type RoomListFilter = (typeof ROOM_LIST_FILTERS)[number];

/** How many of the listed rooms each filter would keep. */
export type RoomListFilterCounts = Readonly<Record<RoomListFilter, number>>;

export const ROOM_LIST_FILTER_ICONS: Readonly<Record<RoomListFilter, IconName>> = {
	unread: 'flag',
	mentions: 'at',
	drafts: 'pencil',
};

export const ROOM_LIST_FILTER_LABELS: Readonly<Record<RoomListFilter, TranslationKey>> = {
	unread: 'Unread',
	mentions: 'Mentions',
	drafts: 'Drafts',
};

/**
 * Whether someone called the user by name in the room or in one of its threads, unless the reader switched the
 * room's mention badge off. `@all` and `@here` reach everyone at once, so they do not count as a mention here.
 */
export const isMentionRoom = (room: SubscriptionWithRoom): boolean =>
	!room.hideMentionStatus && Boolean(room.userMentions || room.tunreadUser?.length);

/** Whether the room holds a message the user started and did not send, its own or one of its threads'. */
export const isDraftRoom = (room: SubscriptionWithRoom): boolean => Boolean(getSubscriptionDraft(room));

const matchers: Readonly<Record<RoomListFilter, (room: SubscriptionWithRoom) => boolean>> = {
	unread: isUnreadRoom,
	mentions: isMentionRoom,
	drafts: isDraftRoom,
};

export const matchesRoomListFilter = (room: SubscriptionWithRoom, filter: RoomListFilter): boolean => matchers[filter](room);

export const emptyRoomListFilterCounts = (): Record<RoomListFilter, number> => ({ unread: 0, mentions: 0, drafts: 0 });
