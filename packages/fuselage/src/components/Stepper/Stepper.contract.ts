import type { AriaAttributes, ReactNode } from 'react';

import type { CommonAttributes } from '../../types/Attributes.contract.js';

export type StepperSize = 'small' | 'medium' | 'large';

export type StepperContract = CommonAttributes &
	Pick<AriaAttributes, 'aria-describedby'> & {
		/** The height of every segment. No size goes below 28px, so each button stays a comfortable touch target. */
		size?: StepperSize;
		children?: ReactNode;
	} & ({ 'aria-label': string } | { 'aria-labelledby': string });
