import { useShortcut } from '@rocket.chat/ui-client';

import { useControlAltShortcut } from '../../hooks/useControlAltShortcut.js';
import { onShortcut } from '../../lib/shortcuts.js';
import { useCallActions } from '../context.js';
import { usePushToTalk } from './usePushToTalk.js';

/** The keyboard shortcuts of a call running in this window: microphone, camera, hand and push to talk. */
export const useCallShortcuts = (): void => {
	const { toggleMic, toggleCamera, toggleHand } = useCallActions();

	useShortcut('$mod+D', onShortcut(toggleMic), {
		scope: 'conference',
		descriptionKey: 'Keyboard_Shortcuts_Mute_Or_Unmute_Microphone',
	});
	useShortcut('$mod+E', onShortcut(toggleCamera), {
		scope: 'conference',
		descriptionKey: 'Keyboard_Shortcuts_Turn_Camera_On_Or_Off',
	});
	useControlAltShortcut('H', toggleHand, 'Keyboard_Shortcuts_Raise_Or_Lower_Hand');

	usePushToTalk();
};
