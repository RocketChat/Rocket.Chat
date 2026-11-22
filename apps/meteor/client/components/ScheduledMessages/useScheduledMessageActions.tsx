import { GenericModal, useFormatDateAndTime } from '@rocket.chat/ui-client';
import { useSetModal, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { isScheduledAtInRange } from '../../../lib/scheduledMessageLimits';
import { useExperimentalEndpoint } from '../../hooks/useExperimentalEndpoint';
import { scheduledMessagesQueryKeys } from '../../lib/queryKeys';
import ScheduleMessageModal from './ScheduleMessageModal';

export const useScheduledMessageActions = () => {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const setModal = useSetModal();
	const dispatchToastMessage = useToastMessageDispatch();
	const sendNow = useExperimentalEndpoint('POST', '/experimental/scheduledMessages.sendNow');
	const deleteScheduledMessage = useExperimentalEndpoint('POST', '/experimental/scheduledMessages.delete');
	const updateScheduledMessage = useExperimentalEndpoint('POST', '/experimental/scheduledMessages.update');
	const formatDateAndTime = useFormatDateAndTime();

	const { mutate, isPending } = useMutation({
		mutationFn: ({ action, scheduledMessageId }: { action: 'sendNow' | 'delete'; scheduledMessageId: string; onDone: () => void }) =>
			action === 'sendNow' ? sendNow({ scheduledMessageId }) : deleteScheduledMessage({ scheduledMessageId }),
		onSuccess: (_, { onDone }) => onDone(),
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: scheduledMessagesQueryKeys.all }),
	});

	const confirmDelete = (scheduledMessageId: string, onDone: () => void) =>
		setModal(
			<GenericModal
				variant='danger'
				title={t('Are_you_sure')}
				confirmText={t('Yes_delete_it')}
				onConfirm={() => {
					setModal(null);
					mutate({ action: 'delete', scheduledMessageId, onDone });
				}}
				onCancel={() => setModal(null)}
				onClose={() => setModal(null)}
			>
				{t('Scheduled_message_delete_warning')}
			</GenericModal>,
		);

	const reschedule = (scheduledMessageId: string, currentScheduledAt: string) => {
		const current = new Date(currentScheduledAt);
		setModal(
			<ScheduleMessageModal
				initialDate={isScheduledAtInRange(current, new Date()) ? current : undefined}
				onConfirm={async (scheduledAt) => {
					try {
						await updateScheduledMessage({ scheduledMessageId, scheduledAt: scheduledAt.toISOString() });
					} catch (error) {
						dispatchToastMessage({ type: 'error', message: error });
						throw error;
					}
					setModal(null);
					dispatchToastMessage({ type: 'success', message: t('Message_rescheduled_for', { date: formatDateAndTime(scheduledAt) }) });
					void queryClient.invalidateQueries({ queryKey: scheduledMessagesQueryKeys.all });
				}}
				onClose={() => setModal(null)}
			/>,
		);
	};

	return {
		reschedule,
		sendNow: (scheduledMessageId: string, onDone: () => void) => mutate({ action: 'sendNow', scheduledMessageId, onDone }),
		confirmDelete,
		isPending,
	};
};
