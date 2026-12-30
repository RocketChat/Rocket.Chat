import { Bubble } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import FloatingBubbleRow from './layout/FloatingBubbleRow';

export type UnreadMessagesIndicatorProps = {
	count: number;
	onJumpButtonClick: () => void;
	onMarkAsReadButtonClick: () => void;
};

const UnreadMessagesIndicator = ({ count, onJumpButtonClick, onMarkAsReadButtonClick }: UnreadMessagesIndicatorProps) => {
	const { t } = useTranslation();

	return (
		<FloatingBubbleRow>
			<Bubble
				onClick={onJumpButtonClick}
				onDismiss={onMarkAsReadButtonClick}
				icon='arrow-up'
				dismissProps={{ 'title': t('Mark_as_read'), 'aria-label': `${t('Mark_as_read')}` }}
			>
				{t('unread_messages_counter', { count })}
			</Bubble>
		</FloatingBubbleRow>
	);
};

export default UnreadMessagesIndicator;
