import { Accordion, AccordionItem, Button, ButtonGroup } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { Trans, useTranslation } from 'react-i18next';

import ModalBody from '../../../../components/ModalBody';
import ModalParagraph from '../../../../components/ModalParagraph';

export type DisableE2EEModalProps = {
	onConfirm: () => void;
	onCancel: () => void;
	roomType: string;
	canResetRoomKey: boolean;
	onResetRoomKey: () => void;
};

const DisableE2EEModal = ({ onConfirm, onCancel, roomType, canResetRoomKey, onResetRoomKey }: DisableE2EEModalProps) => {
	const { t } = useTranslation();

	return (
		<GenericModal
			icon='key'
			title={t('E2E_disable_encryption')}
			variant='warning'
			confirmText={t('E2E_disable_encryption')}
			onConfirm={onConfirm}
			onCancel={onCancel}
			onDismiss={() => undefined}
			annotation={t('Proceed_with_caution')}
		>
			<ModalBody>
				<ModalParagraph>
					<Trans i18nKey='E2E_disable_encryption_description' tOptions={{ roomType }} />
				</ModalParagraph>
				{canResetRoomKey && (
					<>
						<ModalParagraph>{t('E2E_disable_encryption_reset_keys_description')}</ModalParagraph>
						<Accordion>
							<AccordionItem title={t('E2E_reset_encryption_keys')}>
								<ModalBody>
									<ModalParagraph>{t('E2E_reset_encryption_keys_description')}</ModalParagraph>
									<ButtonGroup>
										<Button variant='secondary-danger' size='small' onClick={onResetRoomKey}>
											{t('E2E_reset_encryption_keys_button', { roomType })}
										</Button>
									</ButtonGroup>
								</ModalBody>
							</AccordionItem>
						</Accordion>
					</>
				)}
			</ModalBody>
		</GenericModal>
	);
};

export default DisableE2EEModal;
