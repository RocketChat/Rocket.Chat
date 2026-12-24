import { GenericModal } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import ModalParagraph from '../../../../components/ModalParagraph';

export type EnableE2EEModalProps = {
	onConfirm: () => void;
	onClose: () => void;
	roomType: string;
};

const EnableE2EEModal = ({ onConfirm, onClose, roomType }: EnableE2EEModalProps) => {
	const { t } = useTranslation();

	return (
		<GenericModal
			icon='key'
			title={t('E2E_enable_encryption')}
			variant='warning'
			confirmText={t('E2E_enable_encryption')}
			onConfirm={onConfirm}
			onCancel={onClose}
		>
			<ModalParagraph>{t('E2E_enable_encryption_description', { roomType })}</ModalParagraph>
		</GenericModal>
	);
};

export default EnableE2EEModal;
