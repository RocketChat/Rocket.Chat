import { MessageDeliveryStatus as DeliveryStatus, MessageDeliveryStatusAction } from '@rocket.chat/fuselage';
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
			return <DeliveryStatus variant='sending'>{t('Sending')}</DeliveryStatus>;

		case 'queued':
			return <DeliveryStatus variant='queued'>{t('Message_queued_until_online')}</DeliveryStatus>;

		case 'retrying':
			return (
				<DeliveryStatus
					variant='retrying'
					actions={<MessageDeliveryStatusAction onPress={props.onRetry}>{t('Retry_now')}</MessageDeliveryStatusAction>}
				>
					{t('Message_send_retrying_in', { count: props.retryInSeconds })}
				</DeliveryStatus>
			);

		case 'failed':
			return (
				<DeliveryStatus
					variant='failed'
					actions={
						<>
							<MessageDeliveryStatusAction onPress={props.onRetry}>{t('Retry')}</MessageDeliveryStatusAction>
							<MessageDeliveryStatusAction variant='danger' onPress={props.onDelete}>
								{t('Delete')}
							</MessageDeliveryStatusAction>
						</>
					}
				>
					{t('Message_not_sent')}
				</DeliveryStatus>
			);
	}
};

export default MessageDeliveryStatus;
