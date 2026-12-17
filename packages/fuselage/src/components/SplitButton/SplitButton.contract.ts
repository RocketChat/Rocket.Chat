import type { AriaAttributes, ReactNode } from 'react';

import type { CommonAttributes } from '../../types/Attributes.contract.js';

export type SplitButtonContract = CommonAttributes &
	Pick<AriaAttributes, 'aria-describedby'> & {
		danger?: boolean;
		warning?: boolean;
		success?: boolean;
		primary?: boolean;
		children?: ReactNode;
	} & ({ 'aria-label': string } | { 'aria-labelledby': string });
