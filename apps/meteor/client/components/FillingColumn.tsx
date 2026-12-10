import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type FillingColumnProps = {
	/** The space between the blocks. */
	gap: ComponentProps<typeof Box>['gap'];
	/** The blocks, top to bottom. The last one must scroll on its own, as a `Scrollable` or a `GenericTable` does; the column only gives it the height. */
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
