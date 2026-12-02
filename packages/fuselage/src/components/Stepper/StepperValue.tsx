import type { OutputHTMLAttributes, RefAttributes } from 'react';
import { useContext, useId, useLayoutEffect } from 'react';

import { Text } from '../Text';
import { StepperContext } from './StepperContext';

export type StepperValueProps = RefAttributes<HTMLOutputElement> &
	OutputHTMLAttributes<HTMLOutputElement> & {
		/**
		 * The fixed width of the segment, so the buttons don't move as the value changes: `narrow` fits a short value
		 * such as `125%` or `1.75×`, `wide` one such as `Page 10 of 12`. A longer value is cut with an ellipsis.
		 */
		width?: 'narrow' | 'wide';
	};

/**
 * The value a `Stepper` steps through, shown between its buttons.
 *
 * It describes every button of the group, so the value is read along with the button that gets focus, and it is a polite
 * live region, so each new value is announced as it changes. Pass `aria-live='off'` for a value that changes on its own.
 */
function StepperValue({ id: idProp, width = 'narrow', className, children, ...props }: StepperValueProps) {
	const generatedId = useId();
	const id = idProp ?? generatedId;
	const { size, registerValue } = useContext(StepperContext);

	useLayoutEffect(() => registerValue(id), [id, registerValue]);

	return (
		<output
			id={id}
			aria-live='polite'
			aria-atomic='true'
			className={['rcx-stepper__value', width === 'wide' && 'rcx-stepper__value--wide', className].filter(Boolean).join(' ')}
			{...props}
		>
			<Text is='span' fontScale={size === 'large' ? 'p2' : 'c1'} color='default' truncate>
				{children}
			</Text>
		</output>
	);
}

export default StepperValue;
