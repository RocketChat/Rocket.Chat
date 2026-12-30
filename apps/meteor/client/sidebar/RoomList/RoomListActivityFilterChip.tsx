import { css } from '@rocket.chat/css-in-js';
import { Icon, Tag, useStyle } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { getActivityFilterLabel, getActivityFilterWindowLabel } from '../categories/hooks/useActivityFilterItems';

type RoomListActivityFilterChipProps = {
	activityFilterHours: number;
	inactiveCount: number;
	applied: boolean;
	onToggle: () => void;
};

// The collapse toggle also sets `aria-expanded`, so only the kebab's counts as an open menu.
const revealWindowOnHeaderHover = css`
	.rcx-sidebar-collapse-group__bar:not(:hover, :focus-within, :has(.rcx-sidebar-collapse-group__menu-wrapper [aria-expanded='true']))
		&
		.rcx-tag__inner[class] {
		display: none;
	}
`;

const RoomListActivityFilterChip = ({ activityFilterHours, inactiveCount, applied, onToggle }: RoomListActivityFilterChipProps) => {
	const { t } = useTranslation();
	const revealClassName = useStyle(revealWindowOnHeaderHover);
	// The visible window opens the accessible name, so a speech user can say what they see; the menu's full name follows.
	const windowLabel = getActivityFilterWindowLabel(t, activityFilterHours);
	const filterLabel = getActivityFilterLabel(t, activityFilterHours);
	const nothingHidden = inactiveCount === 0;

	const title = (() => {
		if (nothingHidden) {
			return t('No_inactive_rooms_hidden');
		}
		return applied ? t('Show_inactive', { count: inactiveCount }) : t('Hide_inactive');
	})();

	return (
		<Tag
			is='button'
			pill
			className={revealClassName}
			variant={applied ? 'secondary-info' : 'secondary'}
			disabled={nothingHidden}
			icon={<Icon name='clock' size='x12' />}
			aria-label={t('Activity_filter_label', { window: windowLabel, filter: filterLabel })}
			aria-pressed={applied}
			title={title}
			onPress={onToggle}
		>
			{windowLabel}
		</Tag>
	);
};

export default RoomListActivityFilterChip;
