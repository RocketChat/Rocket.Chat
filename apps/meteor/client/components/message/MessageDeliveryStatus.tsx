import { Button, ButtonGroup, Icon, Stack, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

export type MessageDeliveryStatusProps =
	| { status: 'sending' }
	| { status: 'queued' }
	| { status: 'retrying'; retryInSeconds: number; onRetry: () => void }
	| { status: 'failed'; onRetry: () => void; onDelete: () => void };

/** Says what happened to a message of the user's own that the server has not confirmed yet, under its body. */
const MessageDeliveryStatus = (props: MessageDeliveryStatusProps) => {
	const { t } = useTranslation();

	switch (props.status) {
		case 'sending':
			return (
				<Text fontScale='c1' color='hint' role='status'>
					{t('Sending')}
				</Text>
			);

		case 'queued':
			return (
				<Stack direction='row' gap='x4' align='center' role='status'>
					<Icon name='clock' size='x16' color='hint' />
					<Text fontScale='c1' color='hint'>
						{t('Message_queued_until_online')}
					</Text>
				</Stack>
			);

		case 'retrying':
			return (
				<Stack direction='row' gap='x8' align='center' role='status'>
					<Stack direction='row' gap='x4' align='center'>
						<Icon name='refresh' size='x16' color='status-font-on-warning' />
						<Text fontScale='c1' color='secondary-info'>
							{t('Message_send_retrying_in', { count: props.retryInSeconds })}
						</Text>
					</Stack>
					<Button size='small' variant='secondary' onClick={props.onRetry}>
						{t('Retry_now')}
					</Button>
				</Stack>
			);

		case 'failed':
			return (
				<Stack direction='row' gap='x8' align='center' role='alert'>
					<Stack direction='row' gap='x4' align='center'>
						<Icon name='circle-exclamation' size='x16' color='danger' />
						<Text fontScale='c1' color='danger'>
							{t('Message_not_sent')}
						</Text>
					</Stack>
					<ButtonGroup small>
						<Button size='small' variant='secondary' onClick={props.onRetry}>
							{t('Retry')}
						</Button>
						<Button size='small' variant='secondary-danger' onClick={props.onDelete}>
							{t('Delete')}
						</Button>
					</ButtonGroup>
				</Stack>
			);
	}
};

export default MessageDeliveryStatus;
