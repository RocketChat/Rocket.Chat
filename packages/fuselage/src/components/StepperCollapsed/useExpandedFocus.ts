import { useCallback, useLayoutEffect, useRef } from 'react';

import type { StepperHandle } from '../Stepper/StepperContext';

const focusableSelector = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Moves the focus into the stepper when a press of the button expands it, and back to the button when the stepper folds
 * with the focus inside it. The focus goes to the last enabled button of the stepper or, when none is enabled, to the
 * first control of the expanded part, such as the extra one; the page never scrolls to it.
 */
export const useExpandedFocus = (expanded: boolean) => {
	const triggerRef = useRef<HTMLButtonElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	const stepper = useRef<StepperHandle>(undefined);
	// Where the focus was when the user pressed the button: the press moves the focus in only if it is still there on
	// expanding, so an ignored press or an expansion from elsewhere leaves the focus alone
	const focusAtPress = useRef<Element | null>(null);

	const registerStepper = useCallback((handle: StepperHandle) => {
		stepper.current = handle;
		return () => {
			if (stepper.current === handle) stepper.current = undefined;
		};
	}, []);

	const notePress = useCallback(() => {
		focusAtPress.current = triggerRef.current?.ownerDocument.activeElement ?? null;
	}, []);

	// Runs before the browser reacts to the folded part turning inert, so the focus still sits where it was
	useLayoutEffect(() => {
		const pressedFrom = focusAtPress.current;
		focusAtPress.current = null;

		const content = contentRef.current;
		if (!content) return;

		if (expanded) {
			if (!pressedFrom || content.ownerDocument.activeElement !== pressedFrom) return;
			if (stepper.current?.focusLast({ preventScroll: true })) return;
			content.querySelector<HTMLElement>(focusableSelector)?.focus({ preventScroll: true });
			return;
		}

		if (content.contains(content.ownerDocument.activeElement)) triggerRef.current?.focus({ preventScroll: true });
	}, [expanded]);

	return { triggerRef, contentRef, registerStepper, notePress };
};
