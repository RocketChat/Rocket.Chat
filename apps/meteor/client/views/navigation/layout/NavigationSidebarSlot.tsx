import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type NavigationSidebarSlotProps = {
	/** The sidebar's width, from the layout sizes. */
	width: string;
	/** Slides the sidebar out of view, leaving its room to the content. */
	collapsed: boolean;
	children: ReactNode;
};

/**
 * The sidebar's place in the navigation region.
 */
const NavigationSidebarSlot = ({ width, collapsed, children }: NavigationSidebarSlotProps) => {
	const sidebarWrapStyle = css`
		width: ${width};
		min-width: ${width};
		transition: transform 0.3s;

		&.collapsed {
			transform: translateX(-${width});
			margin-right: -${width};
		}
	`;

	return <Box className={[sidebarWrapStyle, collapsed && 'collapsed hidden-visibility']}>{children}</Box>;
};

export default NavigationSidebarSlot;
