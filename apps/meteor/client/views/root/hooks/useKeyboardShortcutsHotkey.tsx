import { useShortcut } from '@rocket.chat/ui-client';
import { useSetModal } from '@rocket.chat/ui-contexts';

import KeyboardShortcutsModal from '../../../navbar/NavBarSettingsToolbar/UserMenu/KeyboardShortcutsModal';

export const useKeyboardShortcutsHotkey = () => {
	const setModal = useSetModal();

	useShortcut(
		'Shift+?',
		(event) => {
			event.preventDefault();
			setModal(<KeyboardShortcutsModal onClose={() => setModal(null)} />);
		},
		{ label: 'Show keyboard shortcuts', category: 'General' },
	);
};
