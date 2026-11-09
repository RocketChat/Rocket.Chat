import { useMergedRefs } from '@rocket.chat/fuselage-hooks';
import { useContext, useInsertionEffect, useLayoutEffect, useRef, useState } from 'react';

import type { IconButtonContract } from '../Button/IconButton.contract.js';
import { IconButton, type IconButtonProps } from '../Button/index.js';
import type { StepperButtonContract } from './StepperButton.contract.js';
import { StepperContext, StepperSegmentContext, type StepperButtonEntry } from './StepperContext.js';

// Per member of a union, so each way of naming the button keeps its own attribute
type WithoutHandle<T> = T extends unknown ? Omit<T, 'ref'> : never;

// The contract, plus what the web takes of an `IconButton` except the tag, `external` and the deprecated press alias
export type StepperButtonProps = WithoutHandle<StepperButtonContract> &
	Omit<IconButtonProps, keyof IconButtonContract | 'is' | 'external' | 'onClick'> &
	Pick<IconButtonProps, 'ref'>;

/**
 * A secondary-button segment of a `Stepper` that moves its value one step.
 *
 * A button that disables while it has the focus hands the focus to the nearest enabled button of the stepper, so
 * pressing it until it reaches the limit doesn't drop the focus to the page.
 */
function StepperButton({ disabled, className, ref, 'aria-describedby': describedBy, ...props }: StepperButtonProps) {
	const { size, valueId, registerButton, handOffFocus, claimFocus } = useContext(StepperContext);
	const index = useContext(StepperSegmentContext);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const mergedRef = useMergedRefs(buttonRef, ref);
	const [entry] = useState<StepperButtonEntry>(() => ({
		index,
		disabled: !!disabled,
		focus: (options) => {
			if (!buttonRef.current) return false;
			buttonRef.current.focus(options);
			return true;
		},
	}));

	// Ahead of every layout effect of the commit, so a sibling handing the focus on sees this button, just mounted or not, as it is now
	useInsertionEffect(() => {
		entry.index = index;
		entry.disabled = !!disabled;
	});

	useInsertionEffect(() => registerButton(entry), [registerButton, entry]);

	useLayoutEffect(() => {
		const button = buttonRef.current;
		if (!disabled || !button || button !== button.ownerDocument.activeElement) return;

		handOffFocus(entry);
	}, [disabled, handOffFocus, entry]);

	useLayoutEffect(() => claimFocus(entry));

	return (
		<IconButton
			{...props}
			ref={mergedRef}
			// A disabled button drops its fill and blends into the value
			variant={disabled ? undefined : 'secondary'}
			size={size}
			disabled={disabled}
			aria-describedby={describedBy ?? valueId}
			className={['rcx-stepper__button', className].filter(Boolean).join(' ')}
		/>
	);
}

export default StepperButton;
