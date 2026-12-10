import { Box, Icon, Tag } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import type { RoomListFilter, RoomListFilterCounts } from '../lib/roomListFilters';
import { ROOM_LIST_FILTERS, ROOM_LIST_FILTER_ICONS, ROOM_LIST_FILTER_LABELS } from '../lib/roomListFilters';

type RoomListFiltersProps = {
	/** The filter narrowing the list, if any. Only one applies at a time. */
	filter?: RoomListFilter;
	counts: RoomListFilterCounts;
	onToggle: (filter: RoomListFilter) => void;
};

const formatCount = (count: number) => (count > 99 ? '99+' : count);

/**
 * The pills over the room list: each one narrows the list to the rooms that are unread, that mention the user or
 * that hold a draft, and pressing the one in effect lists every room again. They are the same toggle the activity
 * filter's chip is, at the chip's size, so a filter in effect reads the same way in a group header and over the
 * list, and the three fit the sidebar side by side with two-digit counts. Where the labels of a language still do
 * not fit, the pills wrap rather than cut a label or its count short.
 */
const RoomListFilters = ({ filter, counts, onToggle }: RoomListFiltersProps) => {
	const { t } = useTranslation();

	return (
		<Box
			role='group'
			aria-label={t('Room_filters')}
			display='flex'
			flexWrap='wrap'
			flexShrink={0}
			gap='x4'
			paddingInline='x12'
			paddingBlockStart='x8'
			paddingBlockEnd='x4'
		>
			{ROOM_LIST_FILTERS.map((key) => {
				const pressed = filter === key;
				const count = counts[key];

				return (
					<Tag
						key={key}
						is='button'
						pill
						variant={pressed ? 'secondary-info' : 'secondary'}
						icon={<Icon name={ROOM_LIST_FILTER_ICONS[key]} size='x12' />}
						aria-pressed={pressed}
						onPress={() => onToggle(key)}
					>
						{t(ROOM_LIST_FILTER_LABELS[key])}
						{count > 0 && ` ${formatCount(count)}`}
					</Tag>
				);
			})}
		</Box>
	);
};

export default RoomListFilters;
