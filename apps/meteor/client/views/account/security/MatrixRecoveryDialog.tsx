import { FocusScope } from '@react-aria/focus';
import {
	Button,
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
import { ModalBackdrop, ModalPortal } from '@rocket.chat/ui-client';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type MatrixRecoveryDialogProps = {
	title: string;
	variant?: 'info' | 'warning' | 'danger';
	onClose: () => void;
	cancel?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
};

// Keep sensitive dialogs in the live inventory tree so a revocation or changed backup withdraws them immediately.
const MatrixRecoveryDialog = ({ title, variant = 'info', onClose, cancel, actions, children }: MatrixRecoveryDialogProps) => {
	const { t } = useTranslation();
	const titleId = useId();
	return (
		<ModalPortal>
			<ModalBackdrop onDismiss={onClose}>
				<FocusScope contain restoreFocus autoFocus>
					<Modal aria-labelledby={titleId}>
						<ModalHeader>
							<ModalIcon variant={variant} name={variant === 'info' ? 'info' : 'modal-warning'} />
							<ModalHeaderText>
								<ModalTitle id={titleId}>{title}</ModalTitle>
							</ModalHeaderText>
							<ModalClose aria-label={t('Close')} onPress={onClose} />
						</ModalHeader>
						<ModalContent>
							<FieldGroup>{children}</FieldGroup>
						</ModalContent>
						<ModalFooter>
							<ModalFooterControllers wrap>
								{cancel ?? (
									<Button variant='secondary' onPress={onClose}>
										{t('Cancel')}
									</Button>
								)}
								{actions}
							</ModalFooterControllers>
						</ModalFooter>
					</Modal>
				</FocusScope>
			</ModalBackdrop>
		</ModalPortal>
	);
};

export default MatrixRecoveryDialog;
