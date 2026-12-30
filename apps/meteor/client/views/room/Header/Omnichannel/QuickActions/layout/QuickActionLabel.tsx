import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type QuickActionLabelProps = {
	children: ReactNode;
};

/**
 * The label of an omnichannel quick action in the overflow menu, wide enough to keep the menu from crowding.
 */
const QuickActionLabel = ({ children }: QuickActionLabelProps) => (
	<Box fontScale='p2m' minWidth='180px'>
		{children}
	</Box>
);

export default QuickActionLabel;
