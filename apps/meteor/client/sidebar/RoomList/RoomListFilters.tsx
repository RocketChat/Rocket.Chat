import { css } from '@rocket.chat/css-in-js';
import { Box, useStyle } from '@rocket.chat/fuselage';
import { useResizeObserver } from '@rocket.chat/fuselage-hooks';
import { useTranslation } from 'react-i18next';

import RoomListFilterPill from './RoomListFilterPill';
import type { RoomListFilter, RoomListFilterCounts } from '../lib/roomListFilters';
import { ROOM_LIST_FILTERS } from '../lib/roomListFilters';

type RoomListFiltersProps = {
	/** The filter narrowing the list, if any. Only one applies at a time. */
	filter?: RoomListFilter;
	counts: RoomListFilterCounts;
	onToggle: (filter: RoomListFilter) => void;
};

// The pills with every label, laid out where nobody sees them, only to learn how wide that row is.
const fullWidthProbe = css`
	position: absolute;
	inset-block-start: 0;
	inset-inline-start: 0;
	display: flex;
	inline-size: max-content;
	gap: 0.25rem;
	visibility: hidden;
	pointer-events: none;
`;

/**
 * The pills over the room list: each one narrows the list to the rooms that are unread, that mention the user or
 * that hold a draft, and pressing the one in effect lists every room again. They are the same toggle the activity
 * filter's chip is, a size up and filled while in effect: they head the whole list, where the chip sits in the
 * header of one group.
 *
 * They always take one row and span it, sharing what room is left over. While the three fit with their labels,
 * they show them. Where a language's labels or the counts do not fit, the pills that are off fold to their icon
 * and count and only the one in effect keeps its label, so the row never wraps and a count is never cut short.
 */
const RoomListFilters = ({ filter, counts, onToggle }: RoomListFiltersProps) => {
	const { t } = useTranslation();
	const probeClassName = useStyle(fullWidthProbe);
	const { ref: rowRef, contentBoxSize: row } = useResizeObserver<HTMLDivElement>();
	const { ref: probeRef, borderBoxSize: probe } = useResizeObserver<HTMLDivElement>();
	// Until both are measured the labels show, which is also what a renderer that measures nothing gets. Half a
	// pixel of slack keeps a row that fits exactly from folding on a rounding difference.
	const folded = row.inlineSize !== undefined && probe.inlineSize !== undefined && probe.inlineSize > row.inlineSize + 0.5;

	return (
		<Box
			ref={rowRef}
			role='group'
			aria-label={t('Room_filters')}
			position='relative'
			display='flex'
			flexShrink={0}
			gap='x4'
			overflow='hidden'
			paddingInline='x12'
			paddingBlockStart='x12'
			paddingBlockEnd='x4'
		>
			{ROOM_LIST_FILTERS.map((key) => (
				<RoomListFilterPill
					key={key}
					filter={key}
					count={counts[key]}
					pressed={filter === key}
					labelled={!folded || filter === key}
					onToggle={onToggle}
				/>
			))}
			<div ref={probeRef} className={probeClassName} aria-hidden='true'>
				{ROOM_LIST_FILTERS.map((key) => (
					<RoomListFilterPill key={key} filter={key} count={counts[key]} pressed={filter === key} labelled probe />
				))}
			</div>
		</Box>
	);
};

export default RoomListFilters;
