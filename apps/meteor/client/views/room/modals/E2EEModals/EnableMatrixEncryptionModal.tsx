import { Callout, Stack, Text } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useEndpoint, useToastMessageDispatch, useUserId } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { MEGOLM_ALGORITHM } from '../../../../../lib/isMatrixEncryptedMessage';

export type EnableMatrixEncryptionModalProps = {
	rid: string;
	roomId: string;
	direct: boolean;
	onClose: () => void;
};

const EnableMatrixEncryptionModal = ({ rid, roomId, direct, onClose }: EnableMatrixEncryptionModalProps) => {
	const { t } = useTranslation();
	const uid = useUserId();
	const queryClient = useQueryClient();
	const dispatchToast = useToastMessageDispatch();
	const enable = useEndpoint('POST', '/v1/federation.e2ee.enable');
	const { mutate, isPending, isError } = useMutation({
		mutationFn: async () => {
			const { result } = await enable({ rid, roomId });
			if (result.roomId !== roomId || result.algorithm !== MEGOLM_ALGORITHM) throw new Error('Unconfirmed Matrix encryption');
		},
		retry: false,
		onSuccess: async () => {
			const queryKey = ['room-encryption', uid, rid, roomId];
			await queryClient.cancelQueries({ queryKey });
			queryClient.setQueryData(queryKey, true);
			onClose();
			dispatchToast({ type: 'success', message: t('Federation_Matrix_Enabled') });
		},
		onError: () => {
			void queryClient.invalidateQueries({ queryKey: ['room-encryption', uid, rid, roomId] });
		},
	});

	return (
		<GenericModal
			icon='key'
			title={t('E2E_enable_encryption')}
			variant='warning'
			confirmText={t('E2E_enable_encryption')}
			confirmLoading={isPending}
			confirmDisabled={isPending}
			cancelDisabled={isPending}
			onConfirm={() => mutate()}
			onCancel={isPending ? undefined : onClose}
		>
			<Stack>
				<Text is='p'>{direct ? t('Federation_Matrix_Enable_direct') : t('Federation_Matrix_Enable_private')}</Text>
				{isError && <Callout type='danger'>{t('Federation_Matrix_Enable_failed')}</Callout>}
			</Stack>
		</GenericModal>
	);
};

export default EnableMatrixEncryptionModal;
