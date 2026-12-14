import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { Children } from 'react';

export type ChipListProps = {
	/** Each one a `Chip`, such as a selected tag or an applied filter. */
	children: ReactNode;
};

/**
 * Removable chips in a row that wraps onto more lines; nothing when there are none.
 */
const ChipList = ({ children }: ChipListProps) => {
	if (Children.toArray(children).length === 0) {
		return null;
	}

	return (
		<Box display='flex' flexWrap='wrap' alignItems='center' minWidth={0} gap='x8'>
			{children}
		</Box>
	);
};

export default ChipList;
