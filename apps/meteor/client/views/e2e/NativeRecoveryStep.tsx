import { FocusScope } from '@react-aria/focus';
import { ModalBackdrop, ModalPortal } from '@rocket.chat/ui-client';

import { useStoredItem } from '../../hooks/useStoredItem';
import { e2ePasswordPrompts } from '../../lib/e2ee';
import { STORAGE_KEYS } from '../../lib/sdk/storage';
import { useE2EEState } from '../room/hooks/useE2EEState';
import EnterE2EPasswordModal from './EnterE2EPasswordModal';
import SaveE2EPasswordModal from './SaveE2EPasswordModal';

export type NativeRecoveryStepProps = {
	action: 'save' | 'enter';
	onClose: () => void;
	onDone: () => void;
};

const NativeRecoveryStep = ({ action, onClose, onDone }: NativeRecoveryStepProps) => {
	const state = useE2EEState();
	const password = useStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);

	const dialog =
		action === 'save'
			? state === 'SAVE_PASSWORD' &&
				password && <SaveE2EPasswordModal {...e2ePasswordPrompts.getSavePasswordProps(password, onClose, onDone)} />
			: state === 'ENTER_PASSWORD' && <EnterE2EPasswordModal {...e2ePasswordPrompts.getEnterPasswordProps(onClose, onDone)} />;

	if (!dialog) return null;

	return (
		<ModalPortal>
			<ModalBackdrop onDismiss={onClose}>
				<FocusScope contain restoreFocus autoFocus>
					{dialog}
				</FocusScope>
			</ModalBackdrop>
		</ModalPortal>
	);
};

export default NativeRecoveryStep;
