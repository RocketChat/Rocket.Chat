import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { Stack } from '@rocket.chat/fuselage';
import { GenericModal, GenericModalSkeleton } from '@rocket.chat/ui-client';
import { useEndpoint, useStream, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { mapReadReceiptFromApi } from '../../../../lib/utils/mapReadReceiptFromApi';
import ReadReceiptRow from './ReadReceiptRow';

type ReadReceiptsModalProps = {
	messageId: IMessage['_id'];
	rid?: IRoom['_id'];
	onClose: () => void;
};

const readReceiptsQueryKey = (messageId: IMessage['_id']) => ['read-receipts', messageId] as const;

const ReadReceiptsModal = ({ messageId, rid, onClose }: ReadReceiptsModalProps): ReactElement => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const queryClient = useQueryClient();
	const subscribeToNotifyRoom = useStream('notify-room');

	const getReadReceipts = useEndpoint('GET', '/v1/chat.getMessageReadReceipts');

	const readReceiptsResult = useQuery({
		queryKey: readReceiptsQueryKey(messageId),
		queryFn: async () => (await getReadReceipts({ messageId })).receipts.map(mapReadReceiptFromApi),
	});

	useEffect(() => {
		if (!rid) {
			return;
		}
		return subscribeToNotifyRoom(`${rid}/messagesRead`, () => {
			queryClient.invalidateQueries({ queryKey: readReceiptsQueryKey(messageId) });
		});
	}, [rid, messageId, queryClient, subscribeToNotifyRoom]);

	useEffect(() => {
		if (readReceiptsResult.isError) {
			dispatchToastMessage({ type: 'error', message: readReceiptsResult.error });
			onClose();
		}
	}, [dispatchToastMessage, t, onClose, readReceiptsResult.isError, readReceiptsResult.error]);

	if (readReceiptsResult.isLoading || readReceiptsResult.isError) {
		return <GenericModalSkeleton />;
	}

	const readReceipts = readReceiptsResult?.data;

	return (
		<GenericModal title={t('Read_by')} onConfirm={onClose} onClose={onClose}>
			{readReceipts && readReceipts.length < 1 && t('No_results_found')}
			{readReceipts && readReceipts.length > 0 && (
				<Stack is='ul' gap='x8'>
					{readReceipts.map((receipt) => (
						<ReadReceiptRow key={receipt._id} {...receipt} />
					))}
				</Stack>
			)}
		</GenericModal>
	);
};

export default ReadReceiptsModal;
