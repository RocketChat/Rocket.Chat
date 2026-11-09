import type { ReactNode } from 'react';

import type { CommonAttributes } from '../../types/Attributes.contract.js';
import type { IconButtonContract } from '../Button/IconButton.contract.js';
import type { StepperSize } from '../Stepper/Stepper.contract.js';

export type StepperCollapsedContract = CommonAttributes & {
	/** The icon of the button that expands the stepper, e.g. `magnifier` for a zoom. */
	'icon': IconButtonContract['icon'];
	/** Names both the button that expands the stepper and the stepper itself: "Zoom". */
	'aria-label': string;
	/** The height of the button and of every segment of the stepper. */
	'size'?: StepperSize;
	/** Disables the button, so the stepper can't expand: disable it when no step is possible. */
	'disabled'?: boolean;
	/** A control shown before the stepper while it is expanded, such as a button that resets the value. */
	'extra'?: ReactNode;
	/** Whether the stepper is shown instead of the button. */
	'expanded': boolean;
	/** Called with `true` when the button is pressed; the caller decides when to fold the stepper back. */
	'onExpandedChange': (expanded: boolean) => void;
	/** The segments of the stepper: the button that steps down, a `StepperValue` and the button that steps up. */
	'children': ReactNode;
};
