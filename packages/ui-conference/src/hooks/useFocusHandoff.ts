import { getFocusableTreeWalker } from '@react-aria/focus';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

const focusFirstControl = (element: Element) => {
	const control = getFocusableTreeWalker(element, { tabbable: true }).nextNode() as HTMLElement | null;
	control?.focus();
	return !!control;
};

/**
 * Keeps the focus from falling to the page when the element that has it is removed: before the element goes, the focus
 * moves to the one after it, or else to the one before. `onLeave` takes the focus when neither has a control for it.
 */
export const useFocusHandoff = (onLeave: () => void): RefObject<HTMLElement | null> => {
	const ref = useRef<HTMLElement>(null);
	const leave = useStableCallback(onLeave);

	// An effect rather than the ref's own cleanup: that one also runs for an element that stays, when its ref changes.
	useLayoutEffect(
		() => () => {
			const element = ref.current;
			if (!element?.contains(element.ownerDocument.activeElement)) {
				return;
			}

			const sibling = element.nextElementSibling ?? element.previousElementSibling;
			if (!sibling || !focusFirstControl(sibling)) {
				leave();
			}
		},
		[leave],
	);

	return ref;
};
