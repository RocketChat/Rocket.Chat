import { useHoldShortcut } from '@rocket.chat/ui-client';

import { usePushToTalkPreference } from '../../hooks/useCallDevicesInitialState.js';
import { useCallActions, useCallState } from '../context.js';

const PRESSED_BY_SPACE = [
	'button',
	'a[href]',
	'summary',
	'video',
	'audio',
	'[role="button"]',
	'[role="link"]',
	'[role="checkbox"]',
	'[role="switch"]',
	'[role="radio"]',
	'[role="tab"]',
	'[role="option"]',
	'[role="slider"]',
	'[role^="menuitem"]',
].join(', ');

const isPressedBySpace = (target: EventTarget | null): boolean => target instanceof Element && target.closest(PRESSED_BY_SPACE) !== null;

/**
 * Push to talk: while it is turned on, holding Space opens a muted microphone and letting go closes it again.
 * Space keeps its usual meaning wherever the focus is on something it presses or types into.
 */
export const usePushToTalk = (): void => {
	const { pushToTalk: enabled } = usePushToTalkPreference();
	const { self } = useCallState();
	const { pushToTalk } = useCallActions();

	useHoldShortcut(
		'Space',
		(event) => {
			if (!enabled || !self.muted || isPressedBySpace(event.target)) {
				return false;
			}
			pushToTalk(true);
			return true;
		},
		() => pushToTalk(false),
		// Listed among the shortcuts only while it is one.
		{ scope: 'conference', descriptionKey: enabled ? 'Keyboard_Shortcuts_Push_To_Talk' : undefined },
	);
};
