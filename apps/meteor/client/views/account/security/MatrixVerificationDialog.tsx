import EncryptionModal from '../../e2e/EncryptionModal';
import MatrixRecoveryDialog, { type MatrixRecoveryDialogProps } from './MatrixRecoveryDialog';

export type MatrixVerificationDialogProps = MatrixRecoveryDialogProps & { embedded?: boolean; phase?: string; busy?: boolean };

// A profile already owns a modal region. Timeline and device checks stay in their live parent tree.
const MatrixVerificationDialog = ({ embedded, phase, busy, ...props }: MatrixVerificationDialogProps) => {
	if (!embedded) return <MatrixRecoveryDialog {...props} />;

	const { title, onClose, children, cancel, actions } = props;
	return (
		<EncryptionModal
			title={title}
			onClose={onClose}
			data-testid='matrix-verify'
			data-phase={phase}
			aria-busy={busy}
			actions={
				<>
					{cancel}
					{actions}
				</>
			}
		>
			{children}
		</EncryptionModal>
	);
};

export default MatrixVerificationDialog;
