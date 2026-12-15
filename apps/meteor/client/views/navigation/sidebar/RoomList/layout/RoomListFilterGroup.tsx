import { Box, Divider } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RoomListFilterGroupProps = {
	'aria-label': string;
	'children': ReactNode;
};

/**
 * A group of the sidebar's filter tabs, set apart from what follows by a divider.
 */
const RoomListFilterGroup = ({ 'aria-label': ariaLabel, children }: RoomListFilterGroupProps) => (
	<>
		<Box role='tablist' aria-label={ariaLabel} aria-orientation='vertical'>
			{children}
		</Box>
		<Box paddingBlock='x4' paddingInline='x12'>
			<Divider variation='light' flush />
		</Box>
	</>
);

export default RoomListFilterGroup;
