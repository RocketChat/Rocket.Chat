import { useLayoutEffect, useRef } from 'react';

/**
 * What the actions of a group header need from the web: the refs that bring focus back to the title when a focused
 * action disappears. The header's frame module stays free of DOM types.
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
		onFocusCapture: () => {
			focusInActions.current = true;
		},
		onBlurCapture: () => {
			focusInActions.current = false;
		},
	};

	return { titleRef, actionsProps };
};
