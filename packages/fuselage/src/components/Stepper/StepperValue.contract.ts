import type { AriaAttributes, ReactNode } from 'react';

import type { CommonAttributes } from '../../types/Attributes.contract.js';

export type StepperValueContract = CommonAttributes &
	Pick<AriaAttributes, 'aria-live'> & {
		/**
		 * The fixed width of the segment, so the buttons don't move as the value changes: `narrow` fits a short value
		 * such as `125%` or `1.75×`, `wide` one such as `Page 10 of 12`. A longer value is cut with an ellipsis.
		 */
		width?: 'narrow' | 'wide';
		children?: ReactNode;
	};
