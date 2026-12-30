import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RoomStateFrameProps = {
	children: ReactNode;
};

/**
 * Centers a `States` block in the room body, for a room that shows a state instead of its messages.
 */
const RoomStateFrame = ({ children }: RoomStateFrameProps) => (
	<Box display='flex' justifyContent='center' height='full'>
		{children}
	</Box>
);

export default RoomStateFrame;
