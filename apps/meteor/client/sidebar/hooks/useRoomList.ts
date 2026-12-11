import type { ILivechatInquiryRecord, ISidebarCategory } from '@rocket.chat/core-typings';
import { SIDEBAR_SYSTEM_GROUP_KEYS } from '@rocket.chat/core-typings';
import { useDebouncedValue } from '@rocket.chat/fuselage-hooks';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useUserSubscriptions } from '@rocket.chat/ui-contexts';
import { useVideoConfIncomingCalls, useVideoConfWindowEnabled } from '@rocket.chat/ui-video-conf';
import { useMemo } from 'react';

import { filterGroupVisibility, getRoomCategory, useCategoryList } from './useCategoryList';
import type { LiftedActivityFilters } from './useLiftedActivityFilters';
import { useSortQueryOptions } from '../../hooks/useSortQueryOptions';
import { useOpenedRoom } from '../../lib/RoomManager';
import { useOmnichannelEnabled } from '../../views/omnichannel/hooks/useOmnichannelEnabled';
import { useQueuedInquiries } from '../../views/omnichannel/hooks/useQueuedInquiries';
import { HOUR, useActivityFilterClock, useActivityFilterHours } from '../categories/hooks/useActivityFilter';
import { useToggleUnreads } from '../categories/hooks/useToggleUnreads';
import { useUserSidebarCategories } from '../categories/hooks/useUserSidebarCategories';
import type { RoomListFilter, RoomListFilterCounts } from '../lib/roomListFilters';
import { ROOM_LIST_FILTERS, emptyRoomListFilterCounts, matchesRoomListFilter } from '../lib/roomListFilters';
import type { GroupUnreadInfo } from '../lib/unreadRooms';
import { buildUnreadInfo, emptyUnreadInfo, isUnreadRoom } from '../lib/unreadRooms';

const query = { open: { $ne: false } };

const emptyQueue: ILivechatInquiryRecord[] = [];

export type SidebarRoomListGroup = {
	key: string;
	title: string;
	translateTitle: boolean;
	category?: ISidebarCategory;
	showUnreads: boolean;
	keepUnreadsOnTop: boolean;
	activityFilterHours?: number;
	/** Rooms the activity filter leaves out of the expanded group, counted whether or not they are being shown. */
	inactiveCount: number;
	showingInactive: boolean;
	collapsed: boolean;
	rooms: SubscriptionWithRoom[];
	unreadInfo: GroupUnreadInfo;
	empty: boolean;
};

type useRoomListReturnType = {
	groups: SidebarRoomListGroup[];
	groupKeys: string[];
	/** True while a search by name or a filter narrows the list: only what matches is listed, whatever is collapsed. */
	filtering: boolean;
	/** The filter the groups reflect, which trails the one asked for by the settling period. */
	filter?: RoomListFilter;
	/** How many of the listed rooms each filter keeps, whichever is on. */
	filterCounts: RoomListFilterCounts;
	groupsCount: number[];
	totalCount: number;
};

/**
 * When the room was last active, as the activity filter judges it: the sidebar's activity date, or for a room
 * that has none (common on old direct messages), the last time the user read, saw or joined it.
 */
export const getLastActivity = (room: SubscriptionWithRoom): number | undefined => {
	const dates = room.lm ? [room.lm] : [room.lr, room.ls, room.ts];
	const times = dates.map((date) => (date ? new Date(date).getTime() : NaN)).filter((time) => Number.isFinite(time));
	return times.length ? Math.max(...times) : undefined;
};

const matchesFilter = (room: { fname?: string; name?: string }, text: string) =>
	[room.fname, room.name].some((name) => name?.toLocaleLowerCase().includes(text));

export const useRoomList = ({
	collapsedGroups,
	liftedFilters,
	filterText = '',
	filter,
	categories,
}: {
	collapsedGroups?: string[];
	/** The groups showing their inactive rooms this session, each at the window it was lifted at. */
	liftedFilters?: LiftedActivityFilters;
	filterText?: string;
	/** Lists only the rooms that are unread, that mention the user or that hold a draft. */
	filter?: RoomListFilter;
	categories?: readonly string[];
}): useRoomListReturnType => {
	const showOmnichannel = useOmnichannelEnabled();

	const { customCategories } = useUserSidebarCategories();
	const { isShowUnreads, isKeepUnreadsOnTop } = useToggleUnreads();
	const { getActivityFilterHours, hasActivityFilters } = useActivityFilterHours();
	const now = useActivityFilterClock(hasActivityFilters);

	const options = useSortQueryOptions();

	const rooms = useUserSubscriptions(query, options);

	const inquiries = useQueuedInquiries();

	const allCategories = useCategoryList(showOmnichannel, inquiries.enabled);
	const categoryList = useMemo(
		() => (categories ? allCategories.filter((category) => categories.includes(category)) : allCategories),
		[allCategories, categories],
	);

	const incomingCalls = useVideoConfIncomingCalls();

	const openedRoom = useOpenedRoom();
	// With the call window, a ringing call is listed with the calls already running, behind the navbar button —
	// so the sidebar keeps no group of its own for it. Reported as no incoming call rather than by dropping the
	// group: `Incoming_Calls` is a dynamic group, so an empty one is left out, and the room stays in whichever
	// group it would otherwise be in.
	const conferenceWindowEnabled = useVideoConfWindowEnabled();

	const queue = inquiries.enabled ? inquiries.queue : emptyQueue;

	const {
		groups,
		groupKeys,
		filtering,
		filter: appliedFilter,
		filterCounts,
	} = useDebouncedValue(
		useMemo(() => {
			const text = filterText.trim().toLocaleLowerCase();
			// A search by name and a filter both list every match, so while either is on the collapsed state and
			// the activity filter are lifted and the groups left with nothing are dropped.
			const narrowing = Boolean(text) || Boolean(filter);
			const activeCollapsedGroups = narrowing ? undefined : collapsedGroups;
			const filterCounts = emptyRoomListFilterCounts();
			const isCollapsed = (key: string) => activeCollapsedGroups?.includes(key) ?? false;

			const unfilteredGroups = new Map<string, Set<SubscriptionWithRoom>>();
			categoryList.forEach((category) => {
				unfilteredGroups.set(category, new Set<SubscriptionWithRoom>());
			});

			rooms.forEach((room) => {
				if (text && !matchesFilter(room, text)) {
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

				// Counted before the filter in effect drops the room, so the other filters keep saying what they hold.
				ROOM_LIST_FILTERS.forEach((key) => {
					if (matchesRoomListFilter(room, key)) {
						filterCounts[key] += 1;
					}
				});

				if (filter && !matchesRoomListFilter(room, filter)) {
					return;
				}

				targetGroup.add(room);
			});

			if (unfilteredGroups.has('Incoming_Livechats')) {
				// A queued chat is not a room of the user's yet: it has nothing unread, no mention and no draft.
				const listedQueue = filter ? emptyQueue : queue;
				const matchingQueue = text ? listedQueue.filter((inquiry) => matchesFilter(inquiry, text)) : listedQueue;
				unfilteredGroups.set('Incoming_Livechats', new Set(matchingQueue) as unknown as Set<SubscriptionWithRoom>);
			}

			const makeGroup = (key: string, set: Set<SubscriptionWithRoom>): SidebarRoomListGroup => {
				const category = customCategories.find(({ _id }) => _id === key);

				const title = category ? category.name : key;
				const translateTitle = SIDEBAR_SYSTEM_GROUP_KEYS.includes(key as any);
				const collapsed = isCollapsed(key);
				// Whatever is stored for the Unread group stays off: it offers no unread options, so an enabled
				// flag would keep it from ever collapsing with nothing left to turn it off.
				const hasUnreadOptions = key !== 'Unread';
				const showUnreads = hasUnreadOptions && Boolean(category ? category.showUnreads : isShowUnreads(key));
				const keepUnreadsOnTop = hasUnreadOptions && Boolean(category ? category.keepUnreadsOnTop : isKeepUnreadsOnTop(key));
				const activityFilterHours = narrowing ? undefined : getActivityFilterHours(key);
				const showingInactive = activityFilterHours !== undefined && liftedFilters?.[key] === activityFilterHours;
				const allRooms = [...set];
				// A collapsed group still shows the room currently open, so the user can locate themselves in the
				// sidebar, plus its unread rooms when "Show unreads" is enabled.
				const isVisibleWhileCollapsed = (room: SubscriptionWithRoom) => room.rid === openedRoom || (showUnreads && isUnreadRoom(room));
				// The activity filter thins out read rooms; unread ones stay listed whatever their age, and the one
				// currently open always stays. A room with no date at all is kept
				// rather than guessed at. The inactive rooms are counted even while they are shown or the group is
				// collapsed, so the chip and the announcement can say how many the filter hides.
				const activeSince = activityFilterHours ? now - activityFilterHours * HOUR : undefined;
				const isInactive = (room: SubscriptionWithRoom) =>
					activeSince !== undefined && room.rid !== openedRoom && !isUnreadRoom(room) && (getLastActivity(room) ?? Infinity) < activeSince;
				const activeRooms: SubscriptionWithRoom[] = [];
				let inactiveCount = 0;
				for (const room of allRooms) {
					if (isInactive(room)) {
						inactiveCount += 1;
					} else {
						activeRooms.push(room);
					}
				}

				let displayRooms = allRooms;
				if (collapsed) {
					displayRooms = allRooms.filter(isVisibleWhileCollapsed);
				} else if (!showingInactive) {
					displayRooms = activeRooms;
				}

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
					showUnreads,
					keepUnreadsOnTop,
					activityFilterHours,
					inactiveCount,
					showingInactive,
					collapsed,
					rooms: displayRooms,
					// The header total badge only accounts for what the collapsed group hides. Rooms kept visible
					// while collapsed — the open one, and the unread ones when "Show unreads" is on — carry their
					// own counters, so counting them here as well would duplicate them.
					unreadInfo: collapsed ? buildUnreadInfo(allRooms.filter((room) => !isVisibleWhileCollapsed(room))) : emptyUnreadInfo(),
					empty: allRooms.length === 0,
				};
			};

			const groups = filterGroupVisibility(unfilteredGroups, makeGroup);

			return {
				groups: narrowing ? groups.filter((group) => group.rooms.length > 0) : groups,
				groupKeys: groups.map((group) => group.key),
				filtering: narrowing,
				filter,
				filterCounts,
			};
		}, [
			categoryList,
			rooms,
			collapsedGroups,
			incomingCalls,
			conferenceWindowEnabled,
			queue,
			customCategories,
			isShowUnreads,
			isKeepUnreadsOnTop,
			getActivityFilterHours,
			liftedFilters,
			now,
			openedRoom,
			filterText,
			filter,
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
		filter: appliedFilter,
		filterCounts,
		groupsCount,
		totalCount: useMemo(() => groupsCount.reduce((acc, count) => acc + count, 0), [groupsCount]),
	};
};
