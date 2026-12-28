import { Box, Drawer } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type NavigationSidebarSlotProps = {
	/** The sidebar's width, from the layout sizes. */
	width: string;
	/** Slides the sidebar out of view, giving its room back to the content. */
	collapsed: boolean;
	children: ReactNode;
};

/**
 * The sidebar's place in the navigation region.
 */
const NavigationSidebarSlot = ({ width, collapsed, children }: NavigationSidebarSlotProps) => (
	<Drawer type='inline' open={!collapsed}>
		<Box width={width} height='100%'>
			{children}
		</Box>
	</Drawer>
);

export default NavigationSidebarSlot;
