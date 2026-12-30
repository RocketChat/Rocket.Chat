import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type RoomListHeaderProps = {
	ref?: ComponentProps<typeof Box>['ref'];
	children: ReactNode;
};

/**
 * The filter groups above the sidebar's rooms, scrolling with them.
 */
const RoomListHeader = ({ ref, children }: RoomListHeaderProps) => (
	<Box ref={ref} display='flex' flexDirection='column'>
		{children}
	</Box>
);

export default RoomListHeader;
