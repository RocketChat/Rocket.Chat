import { css } from '@rocket.chat/css-in-js';
import { Box, Drawer } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

import { NAVIGATION_DRAWER_ID } from '../../lib/constants';

export type SidebarRegionFrameProps = {
	/** Lays the sidebar over the content as a modal drawer, as on phones. */
	'overlay': boolean;
	/** The sidebar is shown: slid in when overlaid, or given its room beside the content. */
	'open': boolean;
	/** Asks the overlaid sidebar to close, on Escape or a press on the backdrop. */
	'onClose': () => void;
	/** Names the overlaid sidebar, a dialog. */
	'aria-label': string;
	/** Hides the sidebar while the admin, account or rail content is laid over it. */
	'covered': boolean;
	'children': ReactNode;
};

// Content laid over the sidebar that needs the narrowest width carries `rcx-sidebar__fixed-width`
const sidebarWidth = css`
	width: var(--sidebar-width);
	min-width: var(--sidebar-width);

	&:not(:has(.rcx-sidebar__fixed-width)) {
		@media (min-width: 100em) {
			width: var(--sidebar-md-width);
			min-width: var(--sidebar-md-width);
		}

		@media (min-width: 120em) {
			width: var(--sidebar-lg-width);
			min-width: var(--sidebar-lg-width);
		}
	}
`;

/**
 * The sidebar's region beside the main content, wider on wide screens, or slid over the content on phones. The admin,
 * account and rail content is portalled into it, over the sidebar.
 */
const SidebarRegionFrame = ({ overlay, open, onClose, 'aria-label': ariaLabel, covered, children }: SidebarRegionFrameProps) => (
	<Drawer
		id={NAVIGATION_DRAWER_ID}
		type={overlay ? 'overlay' : 'inline'}
		open={open}
		onOpenChange={(next) => !next && onClose()}
		aria-label={overlay ? ariaLabel : undefined}
	>
		<Box id='sidebar-region' position='relative' zIndex={2} display='flex' flexDirection='column' height='100%' className={sidebarWidth}>
			<Box display='flex' flexDirection='column' height='100%' invisible={covered}>
				{children}
			</Box>
		</Box>
	</Drawer>
);

export default SidebarRegionFrame;
