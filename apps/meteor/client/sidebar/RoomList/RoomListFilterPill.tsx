import { css } from '@rocket.chat/css-in-js';
import { Box, Icon, Tag, useStyle } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import type { RoomListFilter } from '../lib/roomListFilters';
import { ROOM_LIST_FILTER_ICONS, ROOM_LIST_FILTER_LABELS } from '../lib/roomListFilters';

const formatCount = (count: number) => (count > 99 ? '99+' : count);

// The pills share whatever the row has left over, so together they always span it.
const grows = css`
	&[class] {
		flex-grow: 1;
	}
`;

// A pill that is off is as small as it gets: if the row is short of room, the label of the one in effect gives
// way, never an icon or a count. (`[class]` outweighs the tag's own grow and shrink.)
const growsNeverShrinks = css`
	&[class] {
		flex-grow: 1;
		flex-shrink: 0;
	}
`;

type RoomListFilterPillProps = {
	filter: RoomListFilter;
	count: number;
	/** The filter is in effect: the pill is filled and shows its name. Off, it is its icon and its count. */
	pressed: boolean;
	onToggle: (filter: RoomListFilter) => void;
};

const RoomListFilterPill = ({ filter, count, pressed, onToggle }: RoomListFilterPillProps) => {
	const { t } = useTranslation();
	const growsClassName = useStyle(grows);
	const wholeClassName = useStyle(growsNeverShrinks);
	const label = t(ROOM_LIST_FILTER_LABELS[filter]);

	return (
		<Tag
			is='button'
			pill
			medium
			weight='regular'
			className={pressed ? growsClassName : wholeClassName}
			// The one in effect is filled, so it is told apart from the others by more than the colour of its text.
			variant={pressed ? 'primary' : 'secondary'}
			icon={<Icon name={ROOM_LIST_FILTER_ICONS[filter]} size='x16' />}
			// Named in full whatever is on screen, so the name always holds what is seen and never lacks the label.
			aria-label={`${label} ${formatCount(count)}`}
			aria-pressed={pressed}
			title={pressed ? undefined : label}
			onPress={() => onToggle(filter)}
		>
			{/* The label gives way before the count does: if it is too long for the row, it is cut and the count stays. */}
			<Box is='span' display='flex' gap='x4'>
				{pressed && (
					<Box is='span' minWidth={0} withTruncatedText>
						{label}
					</Box>
				)}
				{/* A filter that keeps no room says 0, so every pill reads the same way and none is an icon alone. */}
				<Box is='span' flexShrink={0}>
					{formatCount(count)}
				</Box>
			</Box>
		</Tag>
	);
};

export default RoomListFilterPill;
