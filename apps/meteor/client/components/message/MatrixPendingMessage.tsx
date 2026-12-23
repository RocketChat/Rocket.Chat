import type { IMessage } from '@rocket.chat/core-typings';
import {
	Bubble,
	Button,
	ButtonGroup,
	Message,
	MessageBody,
	MessageContainer,
	MessageDivider,
	MessageHeader,
	MessageLeftContainer,
	MessageName,
	MessageTimestamp,
	Stack,
	Text,
} from '@rocket.chat/fuselage';
import { MessageTypes } from '@rocket.chat/message-types';
import { MessageAvatar } from '@rocket.chat/ui-avatar';
import { useSetting, useUser, useUserPreference } from '@rocket.chat/ui-contexts';
import { differenceInSeconds } from 'date-fns/differenceInSeconds';
import { isSameDay } from 'date-fns/isSameDay';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import type { MatrixPending } from '../../lib/chats/matrixOutbox';
import { useMessageListFormatDate, useMessageListFormatTime } from './list/MessageListContext';

export type MatrixPendingMessageProps = {
	entry: MatrixPending;
	previous?: MatrixPending | IMessage;
};

const bodyStyle = { whiteSpace: 'pre-wrap' } as const;

const MatrixPendingMessage = ({ entry, previous }: MatrixPendingMessageProps) => {
	const { t } = useTranslation();
	const user = useUser();
	const showAvatar = useUserPreference<boolean>('displayAvatars');
	const groupingPeriod = useSetting('Message_GroupingPeriod', 300);
	const formatDate = useMessageListFormatDate();
	const formatTime = useMessageListFormatTime();
	const sending = entry.status === 'sending';
	const newDay = !previous || !isSameDay(entry.ts, previous.ts);
	const sequential =
		!newDay &&
		(!previous.tmid || previous.tmid === entry.tmid) &&
		differenceInSeconds(entry.ts, previous.ts) < groupingPeriod &&
		('u' in previous
			? previous.u._id === entry.uid && !previous.alias && !MessageTypes.isSystemMessage(previous)
			: previous.uid === entry.uid);

	return (
		<>
			{newDay && (
				<MessageDivider role='listitem'>
					<Bubble small secondary>
						{formatDate(entry.ts)}
					</Bubble>
				</MessageDivider>
			)}
			<Message
				role='listitem'
				aria-roledescription={entry.tmid ? t('thread_message') : t('message')}
				data-matrix-outbox={entry.status}
				data-outbox-id={entry.id}
				data-own
				isPending={sending}
				sequential={sequential}
				hoverable={false}
			>
				<MessageLeftContainer>
					{!sequential && showAvatar && user?.username && <MessageAvatar username={user.username} size='x36' aria-hidden='true' />}
				</MessageLeftContainer>
				<MessageContainer>
					{!sequential && (
						<MessageHeader>
							<MessageName>{t('You')}</MessageName>
							<MessageTimestamp>{formatTime(entry.ts)}</MessageTimestamp>
						</MessageHeader>
					)}
					<Stack direction='row' align='center' gap='x8' wrap>
						<MessageBody role='document' aria-roledescription={t('message_body')} dir='auto' aria-busy={sending}>
							<span style={bodyStyle}>{entry.text}</span>
						</MessageBody>
						{sending && entry.cancel && (
							<>
								<Text role='status' fontScale='c1' color='secondary-info'>
									{t('Federation_Matrix_Send_waiting_devices')}
								</Text>
								<Button size='small' onClick={entry.cancel}>
									{t('Cancel')}
								</Button>
							</>
						)}
					</Stack>
					{!sending && entry.reviewed && (
						<Stack gap='x8'>
							<Text fontScale='c1'>{t('Federation_Matrix_Outbox_current_recipients')}</Text>
							<Stack direction='row' wrap gap='x8'>
								{entry.reviewed.peers.map((peer) => (
									<Text key={peer} breakWords>
										<bdi>{peer}</bdi>
									</Text>
								))}
							</Stack>
							<ButtonGroup>
								<Button size='small' onClick={entry.reviewed.cancel}>
									{t('Cancel')}
								</Button>
								<Button size='small' variant='primary' onClick={entry.reviewed.confirm}>
									{t('Federation_Matrix_Outbox_send_new')}
								</Button>
							</ButtonGroup>
						</Stack>
					)}
					{!sending && !entry.reviewed && (
						<Stack direction='row' align='center' gap='x8' wrap>
							<Text role='alert' fontScale='c1' color='danger'>
								{t(entry.error ?? 'Federation_Matrix_Send_failed')}
							</Text>
							<ButtonGroup>
								<Button size='small' onClick={entry.review ?? entry.retry}>
									{entry.review ? t('Federation_Matrix_Outbox_review') : t('Retry')}
								</Button>
								<Button size='small' onClick={entry.dismiss}>
									{t('Dismiss')}
								</Button>
							</ButtonGroup>
						</Stack>
					)}
				</MessageContainer>
			</Message>
		</>
	);
};

export default memo(MatrixPendingMessage);
