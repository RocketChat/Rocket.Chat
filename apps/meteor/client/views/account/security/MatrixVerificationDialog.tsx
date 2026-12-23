import {
	FieldGroup,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
} from '@rocket.chat/fuselage';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import MatrixRecoveryDialog, { type MatrixRecoveryDialogProps } from './MatrixRecoveryDialog';

export type MatrixVerificationDialogProps = MatrixRecoveryDialogProps & { embedded?: boolean; phase?: string; busy?: boolean };

// A profile already owns a modal region. Timeline and device checks stay in their live parent tree.
const MatrixVerificationDialog = ({ embedded, phase, busy, ...props }: MatrixVerificationDialogProps) => {
	const { t } = useTranslation();
	const id = useId();
	if (!embedded) return <MatrixRecoveryDialog {...props} />;

	const { title, onClose, children, cancel, actions } = props;
	return (
		<Modal aria-labelledby={id} data-testid='matrix-verify' data-phase={phase} aria-busy={busy}>
			<ModalHeader>
				<ModalTitle id={id}>{title}</ModalTitle>
				<ModalClose aria-label={t('Close')} onPress={onClose} />
			</ModalHeader>
			<ModalContent>
				<FieldGroup>{children}</FieldGroup>
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers wrap>
					{cancel}
					{actions}
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default MatrixVerificationDialog;
