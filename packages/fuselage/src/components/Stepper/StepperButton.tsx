import { useMergedRefs } from '@rocket.chat/fuselage-hooks';
import { useContext, useLayoutEffect, useRef } from 'react';

import { IconButton, type IconButtonProps } from '../Button';
import { StepperContext } from './StepperContext';

export type StepperButtonProps = Omit<
	IconButtonProps,
	'variant' | 'size' | 'pressed' | 'is' | 'external' | 'color' | 'badge' | 'badgePosition' | 'aria-label' | 'aria-labelledby' | 'onClick'
> &
	({ 'aria-label': string } | { 'aria-labelledby': string });

/** The enabled button of the same stepper closest to `button`, preferring the one after it. */
const nearestEnabledButton = (button: Element) => {
	const buttons = [...(button.closest('.rcx-stepper')?.querySelectorAll<HTMLButtonElement>('.rcx-stepper__button') ?? [])];
	const index = buttons.indexOf(button as HTMLButtonElement);

	for (let distance = 1; distance < buttons.length; distance++) {
		const candidate = [buttons[index + distance], buttons[index - distance]].find((other) => other && !other.disabled);
		if (candidate) return candidate;
	}

	return undefined;
};

/**
 * A secondary-button segment of a `Stepper` that moves its value one step.
 *
 * A button that disables while it has the focus hands the focus to the nearest enabled button of the stepper, so
 * pressing it until it reaches the limit doesn't drop the focus to the page.
 */
function StepperButton({ disabled, className, ref, 'aria-describedby': describedBy, ...props }: StepperButtonProps) {
	const { size, valueId } = useContext(StepperContext);
	const buttonRef = useRef<Element>(null);
	const mergedRef = useMergedRefs(buttonRef, ref);

	useLayoutEffect(() => {
		const button = buttonRef.current;
		if (!disabled || !button || button !== button.ownerDocument.activeElement) return;

		nearestEnabledButton(button)?.focus();
	}, [disabled]);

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
