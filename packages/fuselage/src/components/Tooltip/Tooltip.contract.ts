import type { ReactNode } from 'react';

import type { CommonAttributes } from '../../types/Attributes.contract.js';
import type { DisplayAccessibilityAttributes } from '../../types/Display.contract.js';

export type TooltipPlacement =
	| 'top-start'
	| 'top-middle'
	| 'top-end'
	| 'bottom-start'
	| 'bottom-middle'
	| 'bottom-end'
	| 'top'
	| 'left'
	| 'bottom'
	| 'right';

export type TooltipContract = CommonAttributes &
	DisplayAccessibilityAttributes & {
		/** The surface it is painted on. */
		variation?: 'dark' | 'light';
		/** Where the anchor sits, which the arrow points at; without one, the tooltip has no arrow. */
		placement?: TooltipPlacement | null;
		children?: ReactNode;
	};
