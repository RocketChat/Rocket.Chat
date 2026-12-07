import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type FillingColumnProps = {
	/** The space between the blocks. */
	gap: ComponentProps<typeof Box>['gap'];
	/** The blocks, top to bottom; the last one is the one that scrolls. */
	children: ReactNode;
};

/**
 * Blocks in a column that takes the height its page leaves, so the last block, such as a table or a data preview, scrolls inside it instead of the page growing.
 */
const FillingColumn = ({ gap, children }: FillingColumnProps) => (
	<Box display='flex' flexDirection='column' gap={gap} flexGrow={1} minHeight={0}>
		{children}
	</Box>
);

export default FillingColumn;
