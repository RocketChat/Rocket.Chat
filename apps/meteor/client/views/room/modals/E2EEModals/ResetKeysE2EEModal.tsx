import { ModalFooterAnnotation, ModalIcon } from '@rocket.chat/fuselage';
import { ExternalLink, GenericModal, links } from '@rocket.chat/ui-client';
import { useE2EE, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';

import ModalParagraph from '../../../../components/ModalParagraph';

const E2EE_RESET_KEY_LINK = links.go.e2eeGuide;

export type ResetKeysE2EEModalProps = {
	roomType: string;
	roomId: string;
	onCancel: () => void;
};

const ResetKeysE2EEModal = ({ roomType, roomId, onCancel }: ResetKeysE2EEModalProps) => {
	const { t } = useTranslation();
	const { getRoom } = useE2EE();
	const dispatchToastMessage = useToastMessageDispatch();

	const { mutate: resetRoomKey } = useMutation({
		mutationFn: async () => {
			const e2eRoom = await getRoom(roomId);
			if (!e2eRoom) {
				throw new Error('Cannot reset room key');
			}

			await e2eRoom.resetKey();
		},
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('E2E_reset_encryption_keys_success') });
		},
		onError: () => {
			dispatchToastMessage({ type: 'error', message: t('E2E_reset_encryption_keys_error') });
		},
	});

	return (
		<GenericModal
			icon={<ModalIcon variant='danger' name='key' />}
			title={t('E2E_reset_encryption_keys')}
			variant='danger'
			confirmText={t('E2E_reset_encryption_keys')}
			dontAskAgain={<ModalFooterAnnotation>{t('This_action_cannot_be_undone')}</ModalFooterAnnotation>}
			onCancel={onCancel}
			onConfirm={() => resetRoomKey(undefined, { onSettled: onCancel })}
			onDismiss={() => undefined}
		>
			<ModalParagraph>
				<Trans i18nKey='E2E_reset_encryption_keys_modal_description' tOptions={{ roomType }}>
					Resetting E2EE keys is only recommend if no {roomType} member has a valid key to regain access to the previously encrypted
					content. All members may lose access to previously encrypted content.
					<ExternalLink to={E2EE_RESET_KEY_LINK}>Learn more</ExternalLink> about resetting encryption keys. Proceed with caution.
				</Trans>
			</ModalParagraph>
		</GenericModal>
	);
};

export default ResetKeysE2EEModal;
