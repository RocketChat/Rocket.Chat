import { Button, Icon, Message, MessageBody, MessageContainer, MessageLeftContainer, Stack } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import type { MatrixGap } from '../../../../views/room/MessageList/lib/groupMatrixHistory';

const guidance = {
	'away': 'Federation_Matrix_History_away',
	'before-reset': 'Federation_Matrix_History_before_reset',
	'delayed': 'Federation_Matrix_History_delayed',
	'history': 'Federation_Matrix_History_earlier',
	'not-backed-up': 'Federation_Matrix_History_not_backed_up',
	'recovery': 'Federation_Matrix_History_recovery',
	'blocked': 'Federation_Matrix_Key_blocked',
	'denied': 'Federation_Matrix_Key_denied',
	'unavailable': 'Federation_Matrix_History_unavailable',
	'unverified': 'Federation_Matrix_History_unverified',
} as const satisfies Record<MatrixGap['reason'], string>;

type MatrixHistoryGapProps = MatrixGap & { mid: string };

const MatrixHistoryGap = ({ mid, count, reason }: MatrixHistoryGapProps) => {
	const { t } = useTranslation();
	const highlighted = useIsMessageHighlight(mid);
	const restore = reason === 'history' || reason === 'recovery';

	return (
		<Message id={mid} data-mid={mid} role='listitem' tabIndex={0} aria-labelledby={`${mid}-content`} isEditing={highlighted}>
			<MessageLeftContainer>
				<Icon name={reason === 'delayed' || reason === 'away' ? 'clock' : 'key'} size='x16' />
			</MessageLeftContainer>
			<MessageContainer>
				<MessageBody id={`${mid}-content`}>
					<Stack direction='row' align='center' gap='x8' wrap>
						<strong>{t('message_counter', { count })}</strong>
						<span>{t(guidance[reason])}</span>
						{restore && (
							<Button is='a' href='/account/security#matrix-restore' size='small'>
								{t('Federation_Matrix_Restore_history')}
							</Button>
						)}
						{reason === 'unverified' && (
							<Button is='a' href='/account/security#matrix-devices' size='small'>
								{t('Federation_Matrix_Devices')}
							</Button>
						)}
					</Stack>
				</MessageBody>
			</MessageContainer>
		</Message>
	);
};

export default MatrixHistoryGap;
