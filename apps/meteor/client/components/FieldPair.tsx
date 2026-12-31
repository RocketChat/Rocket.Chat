import { Box, Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type FieldPairProps = {
	/** Puts the second field under the first, as on narrow screens. */
	stacked?: boolean;
	start: ReactNode;
	end: ReactNode;
};

/**
 * Two fields that belong together, side by side at equal widths, or one above the other.
 */
const FieldPair = ({ stacked = false, start, end }: FieldPairProps) => (
	<Stack direction={stacked ? 'column' : 'row'} gap='x16' grow>
		<Box width='full' flexShrink={1}>
			{start}
		</Box>
		<Box width='full' flexShrink={1}>
			{end}
		</Box>
	</Stack>
);

export default FieldPair;
