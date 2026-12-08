import type { HTMLAttributes, ReactNode, RefAttributes } from 'react';
import { useId } from 'react';

import { useExpandedFocus } from './useExpandedFocus';
import { IconButton, type IconButtonProps } from '../Button';
import { Stepper, type StepperSize } from '../Stepper';
import { StepperHolderContext } from '../Stepper/StepperContext';

export type StepperCollapsedProps = RefAttributes<HTMLDivElement> &
	Omit<HTMLAttributes<HTMLDivElement>, 'aria-label' | 'aria-labelledby'> & {
		/** The icon of the button that expands the stepper, e.g. `magnifier` for a zoom. */
		'icon': IconButtonProps['icon'];
		/** Names both the button that expands the stepper and the stepper itself: "Zoom". */
		'aria-label': string;
		/** The height of the button and of every segment of the stepper. */
		'size'?: StepperSize;
		/** A control shown before the stepper while it is expanded, such as a button that resets the value. */
		'extra'?: ReactNode;
		/** Whether the stepper is shown instead of the button. */
		'expanded': boolean;
		/** Called with `true` when the button is pressed; the caller decides when to fold the stepper back. */
		'onExpandedChange': (expanded: boolean) => void;
		/** The segments of the stepper: the button that steps down, a `StepperValue` and the button that steps up. */
		'children': ReactNode;
	};

/**
 * A `Stepper` folded into a single icon button until it is needed: pressing the button unfolds the stepper in its
 * place, along with an optional control before it.
 *
 * Expanding grows the control from the button's width to the width of the stepper and its extra control, pushing
 * whatever sits after it in the layout. Place it where that growth has room, or reserve the expanded width.
 */
function StepperCollapsed({
	icon,
	'aria-label': label,
	size = 'large',
	extra,
	expanded,
	onExpandedChange,
	className,
	children,
	...props
}: StepperCollapsedProps) {
	const contentId = useId();

	const { triggerRef, contentRef, registerStepper, notePress } = useExpandedFocus(expanded);

	const expand = () => {
		notePress();
		onExpandedChange(true);
	};

	return (
		<div
			className={['rcx-stepper-collapsed', expanded && 'rcx-stepper-collapsed--expanded', className].filter(Boolean).join(' ')}
			{...props}
		>
			<div className='rcx-stepper-collapsed__trigger' inert={expanded}>
				<IconButton
					ref={triggerRef}
					variant='secondary'
					size={size}
					icon={icon}
					aria-label={label}
					aria-expanded={expanded}
					aria-controls={contentId}
					onPress={expand}
				/>
			</div>
			<div ref={contentRef} id={contentId} className='rcx-stepper-collapsed__content' inert={!expanded}>
				<div className='rcx-stepper-collapsed__controls'>
					{extra}
					<StepperHolderContext.Provider value={registerStepper}>
						<Stepper size={size} aria-label={label}>
							{children}
						</Stepper>
					</StepperHolderContext.Provider>
				</div>
			</div>
		</div>
	);
}

export default StepperCollapsed;
