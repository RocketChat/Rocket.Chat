import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type NavigationSidePanelSlotProps = {
	/** Keeps the side panel's room but hides it, while the sidebar is overlaid or collapsed. */
	hidden: boolean;
	children: ReactNode;
};

/**
 * The side panel's place in the navigation region, next to the sidebar.
 */
const NavigationSidePanelSlot = ({ hidden, children }: NavigationSidePanelSlotProps) => (
	<Box width='x280' className={[hidden && 'hidden-visibility']}>
		{children}
	</Box>
);

export default NavigationSidePanelSlot;
