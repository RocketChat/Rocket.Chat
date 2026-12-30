import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type RoomFrameProps = {
	className?: ComponentProps<typeof Box>['className'];
	children: ReactNode;
};

/**
 * Fills its parent with a room, its skeleton or its error state.
 */
const RoomFrame = ({ className, children }: RoomFrameProps) => (
	<Box className={className} display='flex' width='full' height='full'>
		{children}
	</Box>
);

export default RoomFrame;
