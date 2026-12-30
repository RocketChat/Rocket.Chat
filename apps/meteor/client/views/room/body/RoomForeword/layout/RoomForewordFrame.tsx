import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RoomForewordFrameProps = {
	children: ReactNode;
};

/**
 * Stacks the centered introduction at the start of a direct message: avatars, sentence and names.
 */
const RoomForewordFrame = ({ children }: RoomForewordFrameProps) => (
	<Box display='flex' flexDirection='column' alignItems='center' gap='x16' marginBlock='x8'>
		{children}
	</Box>
);

export default RoomForewordFrame;
