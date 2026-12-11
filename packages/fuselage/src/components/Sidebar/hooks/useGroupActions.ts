import type { FocusEvent, KeyboardEvent, MouseEvent } from 'react';
import { useLayoutEffect, useRef } from 'react';

// The actions sit outside the toggle, so activating one neither collapses nor expands the group; every other key
// still bubbles, so the list keeps its shortcuts.
const stopPropagation = (event: MouseEvent) => event.stopPropagation();
const stopActivationKeys = (event: KeyboardEvent) => {
	if (event.key === 'Enter' || event.key === ' ') {
		event.stopPropagation();
	}
};

/**
 * What the actions of a group header need from the web: the handlers that keep their activation from reaching the
 * header, and the refs that bring focus back to the title when a focused action disappears. The header's frame module
 * stays free of DOM types.
 */
export const useGroupActions = () => {
	const titleRef = useRef<HTMLElement>(null);
	const actionsRef = useRef<HTMLDivElement>(null);
	const focusInActions = useRef(false);

	// An action may disappear while it has focus (a filter chip once nothing is left to hide, say). The browser
	// would drop focus to the document; the title takes it instead, so the keyboard stays on the group.
	useLayoutEffect(() => {
		if (focusInActions.current && !actionsRef.current?.contains(document.activeElement)) {
			focusInActions.current = false;
			titleRef.current?.focus();
		}
	});

	const actionsProps = {
		ref: actionsRef,
		role: 'presentation' as const,
		onClick: stopPropagation,
		onKeyDown: stopActivationKeys,
		onFocusCapture: (_event: FocusEvent) => {
			focusInActions.current = true;
		},
		onBlurCapture: (_event: FocusEvent) => {
			focusInActions.current = false;
		},
	};

	return { titleRef, actionsProps };
};
