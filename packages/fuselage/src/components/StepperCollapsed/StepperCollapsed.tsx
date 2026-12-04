import type { HTMLAttributes, ReactNode, RefAttributes } from 'react';
import { useId, useLayoutEffect, useRef } from 'react';

import { IconButton, type IconButtonProps } from '../Button';
import { Stepper, type StepperSize } from '../Stepper';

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

const focusableSelector = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** The control that takes the focus on expanding: the step-up button, the last of the stepper, or the closest one enabled. */
const entryControl = (content: HTMLElement) =>
	[...content.querySelectorAll<HTMLButtonElement>('.rcx-stepper__button:not(:disabled)')].at(-1) ??
	content.querySelector<HTMLElement>(focusableSelector);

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

	const triggerRef = useRef<HTMLButtonElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	// Where the focus was when the user pressed the button: the press moves the focus in only if it is still there on
	// expanding, so an ignored press or an expansion from elsewhere leaves the focus alone
	const focusAtPress = useRef<Element | null>(null);

	const expand = () => {
		focusAtPress.current = triggerRef.current?.ownerDocument.activeElement ?? null;
		onExpandedChange(true);
	};

	// Runs before the browser reacts to the folded part turning inert, so the focus still sits where it was
	useLayoutEffect(() => {
		const pressedFrom = focusAtPress.current;
		focusAtPress.current = null;

		const content = contentRef.current;
		if (!content) return;

		if (expanded) {
			if (pressedFrom && content.ownerDocument.activeElement === pressedFrom) entryControl(content)?.focus({ preventScroll: true });
			return;
		}

		if (content.contains(content.ownerDocument.activeElement)) triggerRef.current?.focus({ preventScroll: true });
	}, [expanded]);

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
					<Stepper size={size} aria-label={label}>
						{children}
					</Stepper>
				</div>
			</div>
		</div>
	);
}

export default StepperCollapsed;
