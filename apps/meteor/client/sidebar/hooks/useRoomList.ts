import type { ILivechatInquiryRecord, ISidebarCategory, IUserRoomCategory } from '@rocket.chat/core-typings';
import { SIDEBAR_SYSTEM_GROUP_KEYS } from '@rocket.chat/core-typings';
import { useDebouncedValue } from '@rocket.chat/fuselage-hooks';
import { useIsEnterprise } from '@rocket.chat/ui-client';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useUserSubscriptions } from '@rocket.chat/ui-contexts';
import { useVideoConfIncomingCalls, useVideoConfWindowEnabled } from '@rocket.chat/ui-video-conf';
import { useMemo } from 'react';

import { filterGroupVisibility, getRoomCategory, useCategoryList } from './useCategoryList';
import { SIDEBAR_BUILTIN_GROUP_KEYS } from '../../../lib/sidebarBuiltinGroups';
import { useSortQueryOptions } from '../../hooks/useSortQueryOptions';
import { useUserRoomCategories } from '../../hooks/useUserRoomCategories';
import { useOmnichannelEnabled } from '../../views/omnichannel/hooks/useOmnichannelEnabled';
import { useQueuedInquiries } from '../../views/omnichannel/hooks/useQueuedInquiries';
import { useToggleUnreads } from '../categories/hooks/useToggleUnreads';
import { useUserSidebarCategories } from '../categories/hooks/useUserSidebarCategories';
import type { GroupUnreadInfo } from '../lib/unreadRooms';
import { buildUnreadInfo, emptyUnreadInfo, isUnreadRoom } from '../lib/unreadRooms';

const query = { open: { $ne: false } };

const emptyQueue: ILivechatInquiryRecord[] = [];

export type SidebarRoomListGroup = {
	key: string;
	title: string;
	translateTitle: boolean;
	category?: ISidebarCategory;
	userRoomCategory?: IUserRoomCategory;
	showUnreads: boolean;
	keepUnreadsOnTop: boolean;
	collapsed: boolean;
	rooms: SubscriptionWithRoom[];
	unreadInfo: GroupUnreadInfo;
	empty: boolean;
};

type useRoomListReturnType = {
	groups: SidebarRoomListGroup[];
	groupKeys: string[];
	filtering: boolean;
	groupsCount: number[];
	totalCount: number;
};

const matchesFilter = (room: { fname?: string; name?: string }, text: string) =>
	[room.fname, room.name].some((name) => name?.toLocaleLowerCase().includes(text));

export const useRoomList = ({
	collapsedGroups,
	filterText = '',
}: {
	collapsedGroups?: string[];
	filterText?: string;
}): useRoomListReturnType => {
	const showOmnichannel = useOmnichannelEnabled();

	const { data: { isEnterprise = false } = {} } = useIsEnterprise();

	const { customCategories: sidebarCustomCategories } = useUserSidebarCategories();
	const { data: userRoomCategories = [] } = useUserRoomCategories();
	const { isShowUnreads, isKeepUnreadsOnTop } = useToggleUnreads();

	const options = useSortQueryOptions();

	const rooms = useUserSubscriptions(query, options);

	const inquiries = useQueuedInquiries();

	const categoryList = useCategoryList(showOmnichannel, inquiries.enabled);

	const incomingCalls = useVideoConfIncomingCalls();

	// With the call window, a ringing call is listed with the calls already running, behind the navbar button —
	// so the sidebar keeps no group of its own for it. Reported as no incoming call rather than by dropping the
	// group: `Incoming_Calls` is a dynamic group, so an empty one is left out, and the room stays in whichever
	// group it would otherwise be in.
	const conferenceWindowEnabled = useVideoConfWindowEnabled();

	const queue = inquiries.enabled ? inquiries.queue : emptyQueue;

	const { groups, groupKeys, filtering } = useDebouncedValue(
		useMemo(() => {
			const text = filterText.trim().toLocaleLowerCase();
			const activeCollapsedGroups = text ? undefined : collapsedGroups;
			const isCollapsed = (key: string) => activeCollapsedGroups?.includes(key) ?? false;

			const unfilteredGroups = new Map<string, Set<SubscriptionWithRoom>>();
			categoryList.forEach((category) => {
				unfilteredGroups.set(category, new Set<SubscriptionWithRoom>());
			});

			const personalCategoriesByKey = new Map<string, IUserRoomCategory>();
			const personalCategoryKeys: string[] = [];
			const usedGroupKeys = new Set(unfilteredGroups.keys());
			const roomIdToPersonalCategoryKey = new Map<string, string>();

			userRoomCategories
				.filter((category) => !SIDEBAR_BUILTIN_GROUP_KEYS.has(category.name))
				.forEach((category) => {
					let key = category.name;
					while (usedGroupKeys.has(key)) {
						key = `user-room-category:${key}`;
					}
					usedGroupKeys.add(key);
					personalCategoriesByKey.set(key, category);
					personalCategoryKeys.push(key);
					unfilteredGroups.set(key, new Set<SubscriptionWithRoom>());

					for (const roomId of category.roomIds ?? []) {
						if (!roomIdToPersonalCategoryKey.has(roomId)) {
							roomIdToPersonalCategoryKey.set(roomId, key);
						}
					}
				});

			rooms.forEach((room) => {
				if (room.archived || (text && !matchesFilter(room, text))) {
					return;
				}

				const personalCategoryKey = roomIdToPersonalCategoryKey.get(room.rid);
				if (personalCategoryKey) {
					unfilteredGroups.get(personalCategoryKey)?.add(room);
					return;
				}

				const roomCategory = getRoomCategory(room, {
					groups: unfilteredGroups,
					hasIncomingCalls: (rid: SubscriptionWithRoom['rid']) => {
						return !conferenceWindowEnabled && !!incomingCalls.find((call) => call.rid === rid);
					},
				});

				if (!roomCategory) {
					return;
				}

				const targetGroup = unfilteredGroups.get(roomCategory);

				if (!targetGroup) {
					return;
				}

				targetGroup.add(room);
			});

			if (unfilteredGroups.has('Incoming_Livechats')) {
				const matchingQueue = text ? queue.filter((inquiry) => matchesFilter(inquiry, text)) : queue;
				unfilteredGroups.set('Incoming_Livechats', new Set(matchingQueue) as unknown as Set<SubscriptionWithRoom>);
			}

			const makeGroup = (key: string, set: Set<SubscriptionWithRoom>): SidebarRoomListGroup => {
				const category = sidebarCustomCategories.find(({ _id }) => _id === key);
				const userRoomCategory = personalCategoriesByKey.get(key);

				const title = userRoomCategory?.name ?? category?.name ?? key;
				const translateTitle = SIDEBAR_SYSTEM_GROUP_KEYS.includes(key as any);
				const collapsed = isCollapsed(key);
				const showUnreadsForGroup = isEnterprise ? isShowUnreads(key) : false;
				const showUnreads = category ? Boolean(category.showUnreads) : showUnreadsForGroup;
				const keepUnreadsOnTopForGroup = isEnterprise ? isKeepUnreadsOnTop(key) : false;
				const keepUnreadsOnTop = category ? Boolean(category.keepUnreadsOnTop) : keepUnreadsOnTopForGroup;
				const allRooms = [...set];
				const isVisibleWhileCollapsed = (room: SubscriptionWithRoom) => showUnreads && isUnreadRoom(room);
				let displayRooms = collapsed ? allRooms.filter(isVisibleWhileCollapsed) : allRooms;

				// "Keep unreads on top": stable-partition so unread rooms come first, each partition keeping the
				// configured sort (activity / a-z) it already has from the subscription query.
				if (keepUnreadsOnTop) {
					displayRooms = [...displayRooms.filter(isUnreadRoom), ...displayRooms.filter((room) => !isUnreadRoom(room))];
				}

				return {
					key,
					title,
					translateTitle,
					category,
					userRoomCategory,
					showUnreads,
					keepUnreadsOnTop,
					collapsed,
					rooms: displayRooms,
					// The header total badge only accounts for what the collapsed group hides. Rooms kept visible
					// while collapsed — the open one, and the unread ones when "Show unreads" is on — carry their
					// own counters, so counting them here as well would duplicate them.
					unreadInfo: collapsed ? buildUnreadInfo(allRooms.filter((room) => !isVisibleWhileCollapsed(room))) : emptyUnreadInfo(),
					empty: allRooms.length === 0,
				};
			};

			const groups = filterGroupVisibility(unfilteredGroups, isEnterprise, makeGroup);
			const visibleGroupKeys = new Set(groups.map((group) => group.key));
			personalCategoryKeys.forEach((key) => {
				if (visibleGroupKeys.has(key)) return;
				const group = unfilteredGroups.get(key);
				if (group) groups.push(makeGroup(key, group));
			});

			return {
				groups: text ? groups.filter((group) => group.rooms.length > 0) : groups,
				groupKeys: groups.map((group) => group.key),
				filtering: Boolean(text),
			};
		}, [
			categoryList,
			rooms,
			isEnterprise,
			collapsedGroups,
			incomingCalls,
			conferenceWindowEnabled,
			queue,
			sidebarCustomCategories,
			userRoomCategories,
			isShowUnreads,
			isKeepUnreadsOnTop,
			filterText,
		]),
		50,
	);

	// Group ordering is applied AFTER the debounce so that "Move up / Move down"
	// takes effect immediately rather than waiting for the 50 ms settling period.
	const groupsCount = useMemo(() => groups.map((group) => (group.empty ? 0 : group.rooms.length)), [groups]);

	return {
		groups,
		groupKeys,
		filtering,
		groupsCount,
		totalCount: useMemo(() => groupsCount.reduce((acc, count) => acc + count, 0), [groupsCount]),
	};
};
