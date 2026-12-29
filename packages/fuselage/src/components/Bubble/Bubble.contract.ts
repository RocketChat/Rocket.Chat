import type { Keys as IconName } from '@rocket.chat/icons';
import type { AriaAttributes, AriaRole, ReactNode } from 'react';

import type { ActionAccessibilityAttributes, CommonAttributes, TestAttributes } from '../../types/Attributes.contract.js';

/** What the label part or the dismiss button of a bubble takes. */
export type BubblePartContract = TestAttributes & ActionAccessibilityAttributes & { disabled?: boolean };

export type BubbleContract = CommonAttributes &
	Pick<AriaAttributes, 'aria-label' | 'aria-labelledby' | 'aria-describedby' | 'aria-live'> & {
		role?: AriaRole;
		children: ReactNode;
		/** Paints the bubble in the secondary colors. */
		secondary?: boolean;
		/** Renders a 20px tall bubble. */
		small?: boolean;
		icon?: IconName;
		/** Makes the label a button. */
		onClick?: () => void;
		/** Adds a dismiss button after the label. */
		onDismiss?: () => void;
		contentProps?: BubblePartContract;
		dismissProps?: BubblePartContract;
	};
