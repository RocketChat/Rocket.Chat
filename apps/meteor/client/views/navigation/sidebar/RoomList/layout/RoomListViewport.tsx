import { Box } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';

export type RoomListViewportProps = {
	ref?: Ref<HTMLDivElement>;
	children: ReactNode;
};

/**
 * The sidebar area the room list fills and scrolls inside.
 */
const RoomListViewport = ({ ref, children }: RoomListViewportProps) => (
	<Box position='relative' overflow='hidden' height='full' ref={ref}>
		{children}
	</Box>
);

export default RoomListViewport;
