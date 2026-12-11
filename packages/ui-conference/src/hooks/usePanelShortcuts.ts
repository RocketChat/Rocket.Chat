import { useControlAltShortcut } from './useControlAltShortcut.js';
import type { ConferencePanel } from '../context/ConferenceContext.js';

/** Shows or hides the chat and the participants from the keyboard. */
export const usePanelShortcuts = (togglePanel: (panel: ConferencePanel) => void): void => {
	useControlAltShortcut('C', () => togglePanel('chat'), 'Keyboard_Shortcuts_Show_Or_Hide_Chat');
	useControlAltShortcut('P', () => togglePanel('members'), 'Keyboard_Shortcuts_Show_Or_Hide_Participants');
};
