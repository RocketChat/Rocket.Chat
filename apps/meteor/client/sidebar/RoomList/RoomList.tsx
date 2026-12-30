import { Box } from '@rocket.chat/fuselage';
import { GenericNoResults, useMergedRefsV2, useShortTimeAgo } from '@rocket.chat/ui-client';
import { useUserPreference, useUserId } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { useMemo, useRef, useState } from 'react';
import { VisuallyHidden } from 'react-aria';
import { useTranslation } from 'react-i18next';
import type { VirtualizerHandle } from 'virtua';

import { useMoveCategoryPosition } from '../categories/hooks/useMoveCategoryPosition';
import SidebarVirtualList from '../components/SidebarVirtualList';
import { useActivityFilterAnnouncement } from '../hooks/useActivityFilterAnnouncement';
import { SIDEBAR_DYNAMIC_GROUP_KEYS } from '../hooks/useCategoryList';
import { useCollapsedGroups } from '../hooks/useCollapsedGroups';
import { useLiftedActivityFilters } from '../hooks/useLiftedActivityFilters';
import { useOffscreenUnreads } from '../hooks/useOffscreenUnreads';
import { usePreventDefault } from '../hooks/usePreventDefault';
import { useRingingCalls } from '../hooks/useRingingCalls';
import { useRoomList } from '../hooks/useRoomList';
import { useRoomListFilterAnnouncement } from '../hooks/useRoomListFilterAnnouncement';
import { useShortcutOpenMenu } from '../hooks/useShortcutOpenMenu';
import type { RoomListFilter } from '../lib/roomListFilters';
import MoreUnreadsBubble from './MoreUnreadsBubble';
import RoomListCollapser from './RoomListCollapser';
import RoomListFilterEmpty from './RoomListFilterEmpty';
import RoomListFilters from './RoomListFilters';
import RoomListRow from './RoomListRow';
import RoomListRowWrapper from './RoomListRowWrapper';
import RoomListWrapper from './RoomListWrapper';
import { useSidebarListDrag } from './useSidebarListDrag';

const canMoveGroup = (groups: { key: string }[], index: number, direction: 'up' | 'down'): boolean => {
	if (SIDEBAR_DYNAMIC_GROUP_KEYS.includes(groups[index].key)) return false;
	if (direction === 'down') return index + 1 < groups.length;
	return groups.slice(0, index).some((g) => !SIDEBAR_DYNAMIC_GROUP_KEYS.includes(g.key));
};

type SidebarViewMode = 'extended' | 'medium' | 'condensed';

const sidebarRowHeight: Record<SidebarViewMode, number> = {
	condensed: 28,
	medium: 36,
	extended: 48,
};

const SIDEBAR_VIRTUAL_BUFFER_ROWS = 5;

type RoomListProps = {
	filterText?: string;
	categories?: readonly string[];
	empty?: ReactNode;
	/** Shows the pills that narrow the list to the unread rooms, the mentions or the drafts. */
	filters?: boolean;
};

const RoomList = ({ filterText = '', categories, empty, filters = false }: RoomListProps) => {
	const { t } = useTranslation();
	const userId = useUserId();
	const isAnonymous = !userId;

	const { collapsedGroups, handleClick } = useCollapsedGroups();
	const liftedFilters = useLiftedActivityFilters((state) => state.liftedFilters);
	const toggleLifted = useLiftedActivityFilters((state) => state.toggleLifted);
	const dropLifted = useLiftedActivityFilters((state) => state.dropLifted);
	// A visitor reading without an account has nothing unread, no mention and no draft to look for.
	const showFilters = filters && !isAnonymous;
	// The filter lasts while the list is on screen: it is a way of looking at the list, not a setting.
	const [chosenFilter, setChosenFilter] = useState<RoomListFilter>();
	const {
		groups,
		groupKeys,
		filtering,
		filter: appliedFilter,
		filterCounts,
	} = useRoomList({ collapsedGroups, liftedFilters, filterText, filter: showFilters ? chosenFilter : undefined, categories });
	const { announcement, announcementKey, announceActivityFilter } = useActivityFilterAnnouncement(groups);
	const { announcement: filterAnnouncement, announceFilter } = useRoomListFilterAnnouncement(appliedFilter, groups);
	const moveCategory = useMoveCategoryPosition();

	const chooseActivityFilter = (groupKey: string, activityFilterHours: number | undefined) => {
		dropLifted([groupKey]);
		announceActivityFilter(groupKey, activityFilterHours);
	};
	// Pressing the filter in effect lists every room again.
	const toggleFilter = (filter: RoomListFilter) => {
		const next = chosenFilter === filter ? undefined : filter;
		setChosenFilter(next);
		announceFilter(next);
	};
	const virtualizerRef = useRef<VirtualizerHandle>(null);
	const { previousUnread, nextUnread, handleRangeChange } = useOffscreenUnreads({ groups });
	const ringingCalls = useRingingCalls();
	const formatTime = useShortTimeAgo();
	const sidebarViewMode = useUserPreference<SidebarViewMode>('sidebarViewMode') || 'extended';
	const sidebarDisplayAvatar = !!useUserPreference<boolean>('sidebarDisplayAvatar');
	const bufferSize = sidebarRowHeight[sidebarViewMode] * SIDEBAR_VIRTUAL_BUFFER_ROWS;

	const itemData = useMemo(
		() => ({
			t,
			viewMode: sidebarViewMode,
			showAvatar: sidebarDisplayAvatar,
			formatTime,
			isAnonymous,
			userId,
		}),
		[formatTime, isAnonymous, sidebarDisplayAvatar, sidebarViewMode, t, userId],
	);

	const virtualGroups = useMemo(
		() =>
			groups.map((group) => ({
				key: group.key,
				group,
				items: group.rooms,
			})),
		[groups],
	);

	const scrollToUnread = (index: number) => {
		virtualizerRef.current?.scrollToIndex(index, { align: 'center', smooth: true });
	};

	const preventDefaultRef = usePreventDefault();
	const shortcutOpenMenuRef = useShortcutOpenMenu();
	const { ref: dragRef, source: dragSource } = useSidebarListDrag(groups, { groupKeys, canReorder: !filtering });
	const ref = useMergedRefsV2(preventDefaultRef, shortcutOpenMenuRef, dragRef);

	const isGroupDragged = (groupKey: string) => dragSource?.kind === 'group' && dragSource.key === groupKey;

	const content = (() => {
		if (filtering && groups.length === 0) {
			// A search that finds nothing says so, filter or not; a filter alone says what it looks for.
			return appliedFilter && !filterText.trim() ? <RoomListFilterEmpty filter={appliedFilter} /> : <GenericNoResults />;
		}

		if (empty && groups.length === 0) {
			return empty;
		}

		return (
			<Box position='relative' overflow='hidden' height='full' ref={ref}>
				<SidebarVirtualList
					ref={virtualizerRef}
					groups={virtualGroups}
					as={RoomListWrapper}
					bufferSize={bufferSize}
					onRangeChange={handleRangeChange}
					getItemKey={(item) => item._id}
					renderGroup={(group, index) => (
						<RoomListCollapser
							data-drag-key={group.key}
							data-drag-kind='group'
							data-drag-group={group.key}
							dragging={isGroupDragged(group.key)}
							group={group}
							canMoveUp={!filtering && canMoveGroup(groups, index, 'up')}
							canMoveDown={!filtering && canMoveGroup(groups, index, 'down')}
							onMoveUp={() => moveCategory(groupKeys, group.key, 'up')}
							onMoveDown={() => moveCategory(groupKeys, group.key, 'down')}
							onToggleInactive={() => group.activityFilterHours && toggleLifted(group.key, group.activityFilterHours)}
							onActivityFilterChange={(activityFilterHours) => chooseActivityFilter(group.key, activityFilterHours)}
							noncollapsible={filtering}
							onClick={() => handleClick(group.key)}
						/>
					)}
					renderItem={(item, _itemIndex, group, _groupIndex, rowIndex) => (
						<RoomListRowWrapper data-index={rowIndex} data-drag-key={item.rid} data-drag-kind='item' data-drag-group={group.key}>
							<RoomListRow
								data={itemData}
								item={item}
								videoConfActions={ringingCalls.get(item.rid)}
								dragging={isGroupDragged(group.key) || (dragSource?.kind === 'item' && dragSource.key === item.rid)}
							/>
						</RoomListRowWrapper>
					)}
				/>
				{previousUnread && (
					<MoreUnreadsBubble direction='up' mention={previousUnread.mention} onClick={() => scrollToUnread(previousUnread.index)} />
				)}
				{nextUnread && <MoreUnreadsBubble direction='down' mention={nextUnread.mention} onClick={() => scrollToUnread(nextUnread.index)} />}
				<VisuallyHidden elementType='div' role='status' aria-live='polite'>
					<span key={announcementKey}>{announcement}</span>
				</VisuallyHidden>
			</Box>
		);
	})();

	if (!showFilters) {
		return content;
	}

	return (
		<>
			<RoomListFilters filter={chosenFilter} counts={filterCounts} onToggle={toggleFilter} />
			{content}
			<VisuallyHidden elementType='div' role='status' aria-live='polite'>
				{filterAnnouncement}
			</VisuallyHidden>
		</>
	);
};

export default RoomList;
