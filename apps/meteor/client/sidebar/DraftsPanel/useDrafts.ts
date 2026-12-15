import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useUserSubscriptions } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';

import { useSortQueryOptions } from '../../hooks/useSortQueryOptions';
import type { RoomListRowDraft } from '../RoomList/SidebarItemTemplateWithData';

export type Draft = RoomListRowDraft & {
	key: string;
	room: SubscriptionWithRoom;
};

const query = { open: { $ne: false } };

/** Every unfinished message in the open rooms, the room's own before its threads', in the room list's sort order. */
export const getDrafts = (subscriptions: SubscriptionWithRoom[]): Draft[] =>
	subscriptions.flatMap((room) => {
		if (room.archived) {
			return [];
		}

		const roomDraft: Draft[] = room.draft ? [{ key: room._id, room, text: room.draft }] : [];
		const threadDrafts = Object.entries(room.threadDrafts ?? {}).flatMap(([tmid, text]) =>
			text ? [{ key: `${room._id}:${tmid}`, room, tmid, text }] : [],
		);

		return [...roomDraft, ...threadDrafts];
	});

export const useDrafts = (): Draft[] => {
	const subscriptions = useUserSubscriptions(query, useSortQueryOptions());

	return useMemo(() => getDrafts(subscriptions), [subscriptions]);
};
