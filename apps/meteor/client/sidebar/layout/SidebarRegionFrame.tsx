import { Box, Drawer } from '@rocket.chat/fuselage';
import { useMediaQuery } from '@rocket.chat/fuselage-hooks';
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
	/** Keeps the narrowest width on wide screens, for content laid over the sidebar that needs it. */
	'fixedWidth': boolean;
	/** Hides the sidebar while the admin, account or rail content is laid over it. */
	'covered': boolean;
	'children': ReactNode;
};

const useSidebarWidth = (fixedWidth: boolean) => {
	const wide = useMediaQuery('(min-width: 100em)');
	const wider = useMediaQuery('(min-width: 120em)');

	if (fixedWidth || !wide) {
		return 'var(--sidebar-width)';
	}

	return wider ? 'var(--sidebar-lg-width)' : 'var(--sidebar-md-width)';
};

/**
 * The sidebar's region beside the main content, wider on wide screens, or slid over the content on phones. The admin,
 * account and rail content is portalled into it, over the sidebar.
 */
const SidebarRegionFrame = ({
	overlay,
	open,
	onClose,
	'aria-label': ariaLabel,
	fixedWidth,
	covered,
	children,
}: SidebarRegionFrameProps) => {
	const width = useSidebarWidth(fixedWidth);

	return (
		<Drawer
			id={NAVIGATION_DRAWER_ID}
			type={overlay ? 'overlay' : 'inline'}
			open={open}
			onOpenChange={(next) => !next && onClose()}
			aria-label={overlay ? ariaLabel : undefined}
		>
			<Box
				id='sidebar-region'
				position='relative'
				zIndex={2}
				display='flex'
				flexDirection='column'
				height='100%'
				width={width}
				minWidth={width}
			>
				<Box display='flex' flexDirection='column' height='100%' invisible={covered}>
					{children}
				</Box>
			</Box>
		</Drawer>
	);
};

export default SidebarRegionFrame;
