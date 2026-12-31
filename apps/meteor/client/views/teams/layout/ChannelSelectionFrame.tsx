import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ChannelSelectionFrameProps = {
	children: ReactNode;
};

/**
 * The fixed-height area a team's channel selection table scrolls in, inside a modal.
 */
const ChannelSelectionFrame = ({ children }: ChannelSelectionFrameProps) => (
	<Box display='flex' flexDirection='column' height='x200'>
		{children}
	</Box>
);

export default ChannelSelectionFrame;
