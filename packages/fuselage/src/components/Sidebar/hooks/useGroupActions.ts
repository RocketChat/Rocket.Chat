import type { FocusEvent } from 'react';
import { useLayoutEffect, useRef } from 'react';

/**
 * What the actions of a group header need from the web: the refs that bring focus back to the title when a focused
 * action disappears. The header's frame module stays free of DOM types.
 */
export const useGroupActions = () => {
	const titleRef = useRef<HTMLElement>(null);
	const focusedAction = useRef<HTMLElement | null>(null);

	// An action may disappear while it has focus (a filter chip once nothing is left to hide, say). The browser
	// would drop focus to the document; the title takes it instead, so the keyboard stays on the group.
	useLayoutEffect(() => {
		const focused = focusedAction.current;
		if (!focused || focused.isConnected) {
			return;
		}

		focusedAction.current = null;
		const { activeElement, body } = focused.ownerDocument;
		if (!activeElement || activeElement === body) {
			titleRef.current?.focus();
		}
	});

	const actionsProps = {
		onFocusCapture: (event: FocusEvent<HTMLElement>) => {
			focusedAction.current = event.target;
		},
		onBlurCapture: () => {
			focusedAction.current = null;
		},
	};

	return { titleRef, actionsProps };
};
