import { useShortcut } from '@rocket.chat/ui-client';
import type { ShortcutScope } from '@rocket.chat/ui-client';
import { useSetModal } from '@rocket.chat/ui-contexts';

import KeyboardShortcutsModal from '../../../navbar/NavBarSettingsToolbar/UserMenu/KeyboardShortcutsModal';

export const useKeyboardShortcutsHotkey = (scope: ShortcutScope = 'workspace') => {
	const setModal = useSetModal();

	useShortcut(
		'Shift+?',
		(event) => {
			event.preventDefault();
			setModal(<KeyboardShortcutsModal onClose={() => setModal(null)} />);
		},
		{ scope, descriptionKey: 'Keyboard_Shortcuts_Show_Keyboard_Shortcuts', category: 'General' },
	);
};
