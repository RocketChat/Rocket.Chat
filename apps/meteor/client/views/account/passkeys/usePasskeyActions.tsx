import type { IPasskey } from '@rocket.chat/core-typings';
import { useSetModal } from '@rocket.chat/ui-contexts';

import PasskeyNameModal from './PasskeyNameModal';
import { useRemovePasskey } from './useRemovePasskey';

/** Renaming and removing one of the user's passkeys, each through its own modal. */
export const usePasskeyActions = ({ onRemoved }: { onRemoved: () => void }) => {
	const setModal = useSetModal();
	const removePasskey = useRemovePasskey({ onRemoved });

	return {
		renamePasskey: (passkey: Pick<IPasskey, '_id' | 'name'>) =>
			setModal(<PasskeyNameModal passkey={passkey} onClose={() => setModal(null)} />),
		removePasskey,
	};
};
