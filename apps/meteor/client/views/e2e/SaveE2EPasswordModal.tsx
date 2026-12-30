import { CopyableCode, ExternalLink, GenericModal, links } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import ModalBody from '../../components/ModalBody';
import ModalParagraph from '../../components/ModalParagraph';

export type SaveE2EPasswordModalProps = {
	randomPassword: string;
	onClose: () => void;
	onCancel: () => void;
	onConfirm: () => Promise<void>;
};

const DOCS_URL = links.go.e2eeGuide;

const SaveE2EPasswordModal = ({ randomPassword, onClose, onCancel, onConfirm }: SaveE2EPasswordModalProps) => {
	const { t } = useTranslation();

	return (
		<GenericModal
			onClose={onClose}
			onCancel={onCancel}
			onConfirm={() => void onConfirm()}
			cancelText={t('Do_It_Later')}
			confirmText={t('I_Saved_My_Password')}
			variant='warning'
			title={t('Save_your_new_E2EE_password')}
			annotation={t('You_can_do_from_account_preferences')}
		>
			<ModalBody>
				<ModalParagraph>
					{t('E2E_password_reveal_text')} <ExternalLink to={DOCS_URL}>{t('Learn_more_about_E2EE')}</ExternalLink>
				</ModalParagraph>
				<ModalParagraph>
					<strong>{t('E2E_password_save_text')}</strong>
				</ModalParagraph>
				<CopyableCode label={t('Your_E2EE_password_is')} code={randomPassword} />
			</ModalBody>
		</GenericModal>
	);
};

export default SaveE2EPasswordModal;
