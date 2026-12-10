import { Box } from '@rocket.chat/fuselage';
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

/**
 * The pills over the room list: each one narrows the list to the rooms that are unread, that mention the user or
 * that hold a draft, and pressing the one in effect lists every room again. They are the same toggle the activity
 * filter's chip is, a size up and filled while in effect: they head the whole list, where the chip sits in the
 * header of one group.
 *
 * A pill that is off is its icon and its count, with its name as a tooltip; only the one in effect shows its name.
 * So the row reads the same in every language, takes one line and spans it, the pills sharing what room is left
 * over. Should a name still be too long for the row, it is cut short, never an icon or a count.
 */
const RoomListFilters = ({ filter, counts, onToggle }: RoomListFiltersProps) => {
	const { t } = useTranslation();

	return (
		<Box
			role='group'
			aria-label={t('Room_filters')}
			display='flex'
			flexShrink={0}
			gap='x4'
			overflow='hidden'
			paddingInline='x12'
			paddingBlockStart='x12'
			paddingBlockEnd='x4'
		>
			{ROOM_LIST_FILTERS.map((key) => (
				<RoomListFilterPill key={key} filter={key} count={counts[key]} pressed={filter === key} onToggle={onToggle} />
			))}
		</Box>
	);
};

export default RoomListFilters;
