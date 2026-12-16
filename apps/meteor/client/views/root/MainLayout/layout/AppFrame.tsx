import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type AppFrameProps = {
	/** The workspace runs inside another page's frame, without its navigation. */
	embedded?: boolean;
	/** Holds the sidebar next to the main content. */
	withNavigation?: boolean;
	children: ReactNode;
};

/**
 * The surface every signed-in screen sits on, below the top bar.
 */
const AppFrame = ({ embedded, withNavigation, children }: AppFrameProps) => (
	<Box
		backgroundColor='surface-light'
		id='rocket-chat'
		className={[embedded && 'embedded-view', withNavigation && 'menu-nav'].filter(Boolean).join(' ') || undefined}
	>
		{children}
	</Box>
);

export default AppFrame;
