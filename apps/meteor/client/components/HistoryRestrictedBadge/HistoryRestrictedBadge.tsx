import { Icon } from '@rocket.chat/fuselage';
import { useFormatDateAndTime } from '@rocket.chat/ui-client';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

export type HistoryRestrictedBadgeProps = Pick<ComponentProps<typeof Icon>, 'size'> & {
	historyVisibleFrom: string | Date;
};

const HistoryRestrictedBadge = ({ historyVisibleFrom, size = 'x20' }: HistoryRestrictedBadgeProps) => {
	const { t } = useTranslation();
	const formatDateAndTime = useFormatDateAndTime();

	return (
		<Icon
			size={size}
			role='status'
			color='hint'
			name='eye-off'
			aria-hidden='false'
			title={t('Messages_hidden_before_date', { date: formatDateAndTime(historyVisibleFrom) })}
		/>
	);
};

export default HistoryRestrictedBadge;
