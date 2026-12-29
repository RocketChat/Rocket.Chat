import {
	FieldGroup,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalHeaderText,
	ModalIcon,
	ModalTitle,
} from '@rocket.chat/fuselage';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type EncryptionModalProps = {
	'title': string;
	'variant'?: 'info' | 'warning' | 'danger';
	'onClose': () => void;
	'closeDisabled'?: boolean;
	'actions': ReactNode;
	'children': ReactNode;
	'data-testid'?: string;
	'data-phase'?: string;
	'aria-busy'?: boolean;
};

const EncryptionModal = ({
	title,
	variant,
	onClose,
	closeDisabled,
	actions,
	children,
	'data-testid': testId,
	'data-phase': phase,
	'aria-busy': busy,
}: EncryptionModalProps) => {
	const { t } = useTranslation();
	const id = useId();
	return (
		<Modal aria-labelledby={id} data-testid={testId} data-phase={phase} aria-busy={busy}>
			<ModalHeader>
				{variant && <ModalIcon variant={variant} name={variant === 'info' ? 'info' : 'modal-warning'} />}
				<ModalHeaderText>
					<ModalTitle id={id}>{title}</ModalTitle>
				</ModalHeaderText>
				<ModalClose aria-label={t('Close')} disabled={closeDisabled} onPress={onClose} />
			</ModalHeader>
			<ModalContent>
				<FieldGroup>{children}</FieldGroup>
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers wrap>{actions}</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default EncryptionModal;
