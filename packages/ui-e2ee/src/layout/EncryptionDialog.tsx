import { FocusScope } from '@react-aria/focus';
import { Button, FieldGroup } from '@rocket.chat/fuselage';
import { GenericModal, ModalBackdrop, ModalPortal } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type EncryptionDialogProps = {
	title: string;
	variant?: 'info' | 'warning' | 'danger';
	onClose: () => void;
	cancel?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
	/** The caller already owns a modal region, such as a user profile. */
	embedded?: boolean;
	phase?: string;
	busy?: boolean;
};

// Keep sensitive dialogs in the live inventory tree so a revocation or changed backup withdraws them immediately.
const EncryptionDialog = ({
	title,
	variant = 'info',
	onClose,
	cancel,
	actions,
	children,
	embedded,
	phase,
	busy,
}: EncryptionDialogProps) => {
	const { t } = useTranslation();
	const modal = (
		<GenericModal
			title={title}
			variant={variant}
			icon={embedded ? null : undefined}
			onClose={onClose}
			data-testid={embedded ? 'matrix-verify' : undefined}
			data-phase={embedded ? phase : undefined}
			aria-busy={embedded ? busy : undefined}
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
			<FieldGroup>{children}</FieldGroup>
		</GenericModal>
	);
	if (embedded) return modal;

	return (
		<ModalPortal>
			<ModalBackdrop onDismiss={onClose}>
				<FocusScope contain restoreFocus autoFocus>
					{modal}
				</FocusScope>
			</ModalBackdrop>
		</ModalPortal>
	);
};

export default EncryptionDialog;
