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

// A pill without its label is as small as it gets: if the row is still short of room, the label of the one in
// effect gives way, never an icon or a count. (`[class]` outweighs the tag's own grow and shrink.)
const growsNeverShrinks = css`
	&[class] {
		flex-grow: 1;
		flex-shrink: 0;
	}
`;

type RoomListFilterPillProps = {
	filter: RoomListFilter;
	count: number;
	pressed: boolean;
	/** False once the row is short of room: the pill is then its icon and its count, and its name is a tooltip. */
	labelled: boolean;
	/** A stand-in that is only measured: it cannot be pressed, focused or heard. */
	probe?: boolean;
	onToggle?: (filter: RoomListFilter) => void;
};

const RoomListFilterPill = ({ filter, count, pressed, labelled, probe = false, onToggle }: RoomListFilterPillProps) => {
	const { t } = useTranslation();
	const growsClassName = useStyle(grows);
	const wholeClassName = useStyle(growsNeverShrinks);
	const label = t(ROOM_LIST_FILTER_LABELS[filter]);
	const counted = count > 0;

	return (
		<Tag
			is='button'
			pill
			medium
			weight='regular'
			className={labelled ? growsClassName : wholeClassName}
			// The one in effect is filled, so it is told apart from the others by more than the colour of its text.
			variant={pressed ? 'primary' : 'secondary'}
			icon={<Icon name={ROOM_LIST_FILTER_ICONS[filter]} size='x16' />}
			disabled={probe}
			tabIndex={probe ? -1 : undefined}
			// Named in full whatever is on screen, so the name always holds what is seen and never loses the label.
			aria-label={counted ? `${label} ${formatCount(count)}` : label}
			aria-pressed={pressed}
			title={labelled ? undefined : label}
			onPress={() => onToggle?.(filter)}
		>
			{/* The label gives way before the count does: if even one label is too long, it is cut and the count stays. */}
			<Box is='span' display='flex' gap='x4'>
				{labelled && (
					<Box is='span' minWidth={0} withTruncatedText>
						{label}
					</Box>
				)}
				{counted && (
					<Box is='span' flexShrink={0}>
						{formatCount(count)}
					</Box>
				)}
			</Box>
		</Tag>
	);
};

export default RoomListFilterPill;
