import { FocusScope } from '@react-aria/focus';
import { Button } from '@rocket.chat/fuselage';
import { ModalBackdrop, ModalPortal } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import EncryptionModal from '../layout/EncryptionModal.js';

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
	return (
		<ModalPortal>
			<ModalBackdrop onDismiss={onClose}>
				<FocusScope contain restoreFocus autoFocus>
					<EncryptionModal
						title={title}
						variant={variant}
						onClose={onClose}
						actions={
							<>
								{cancel ?? (
									<Button variant='secondary' onPress={onClose}>
										{t('Cancel')}
									</Button>
								)}
								{actions}
							</>
						}
					>
						{children}
					</EncryptionModal>
				</FocusScope>
			</ModalBackdrop>
		</ModalPortal>
	);
};

export default MatrixRecoveryDialog;
