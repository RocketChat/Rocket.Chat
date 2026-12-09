import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useShortcut } from '@rocket.chat/ui-client';
import { useEffect, useRef } from 'react';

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
	const talking = useRef(false);

	const release = useStableCallback(() => {
		if (!talking.current) {
			return;
		}
		talking.current = false;
		pushToTalk(false);
	});

	useShortcut(
		'Space',
		(event) => {
			if (talking.current) {
				event.preventDefault();
				return;
			}

			if (!enabled || event.repeat || !self.muted || isPressedBySpace(event.target)) {
				return;
			}

			event.preventDefault();
			talking.current = true;
			pushToTalk(true);
		},
		// Listed among the shortcuts only while it is one.
		{ scope: 'conference', descriptionKey: enabled ? 'Keyboard_Shortcuts_Push_To_Talk' : undefined },
	);

	// A key let go while another window has the focus never reports it, so losing the focus counts as letting go.
	useEffect(() => {
		const onKeyUp = (event: KeyboardEvent) => {
			if (event.code === 'Space') {
				release();
			}
		};

		window.addEventListener('keyup', onKeyUp);
		window.addEventListener('blur', release);

		return () => {
			window.removeEventListener('keyup', onKeyUp);
			window.removeEventListener('blur', release);
			release();
		};
	}, [release]);
};
