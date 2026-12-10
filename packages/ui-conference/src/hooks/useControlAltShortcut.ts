import { useShortcut } from '@rocket.chat/ui-client';

import { isShortcutLetter, onShortcut } from '../lib/shortcuts.js';

type Letter = 'C' | 'H' | 'P';

/**
 * A `Ctrl + Alt + letter` shortcut of the conference window, on whichever key the reader's layout has that letter.
 * Where the layout reports no plain letter for the press, the letter's place on a QWERTY keyboard stands in for it.
 */
export const useControlAltShortcut = (letter: Letter, action: () => void, descriptionKey: string): void => {
	const handler = onShortcut(action);

	useShortcut(`Control+Alt+${letter}`, handler, { scope: 'conference', descriptionKey });

	// Undescribed, so the shortcut is listed once.
	useShortcut(
		`Control+Alt+Key${letter}`,
		(event) => {
			if (!isShortcutLetter(event.key)) {
				handler(event);
			}
		},
		// Behind every shortcut's letter: a press that reports another shortcut's letter on this key is that shortcut's.
		{ scope: 'conference', fallback: true },
	);
};
