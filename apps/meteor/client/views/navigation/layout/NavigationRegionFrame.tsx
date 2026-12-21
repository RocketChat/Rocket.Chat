import { Box, Drawer } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

import { NAVIGATION_DRAWER_ID } from '../../../lib/constants';

export type NavigationRegionFrameProps = {
	/** The id the sidebar portal renders the admin and account sidebars into, laid over the region's own content. */
	'id': string;
	/** Lays the region over the content as a modal drawer, as on tablets and phones. */
	'overlay': boolean;
	/** The overlaid region is shown. */
	'open': boolean;
	/** Asks the overlaid region to close, on Escape or a press on the backdrop. */
	'onClose': () => void;
	/** Names the overlaid region, a dialog. */
	'aria-label': string;
	'children': ReactNode;
};

/**
 * The region that holds the sidebar and the side panel, next to the main content or slid over it.
 */
const NavigationRegionFrame = ({ id, overlay, open, onClose, 'aria-label': ariaLabel, children }: NavigationRegionFrameProps) => (
	<Drawer
		id={NAVIGATION_DRAWER_ID}
		type={overlay ? 'overlay' : 'inline'}
		open={overlay ? open : true}
		onOpenChange={(next) => !next && onClose()}
		aria-label={overlay ? ariaLabel : undefined}
	>
		<Box id={id} position='relative' zIndex={2} display='flex' height='100%'>
			{children}
		</Box>
	</Drawer>
);

export default NavigationRegionFrame;
