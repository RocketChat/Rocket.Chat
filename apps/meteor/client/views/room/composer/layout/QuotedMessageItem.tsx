import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type QuotedMessageItemProps = {
	dismiss: ReactNode;
	children: ReactNode;
};

/**
 * One message about to be quoted, with the action that drops it in its top corner.
 */
const QuotedMessageItem = ({ dismiss, children }: QuotedMessageItemProps) => (
	<Box display='flex' position='relative'>
		{children}
		<Box position='absolute' insetInlineEnd='x8' insetBlockStart='x12'>
			{dismiss}
		</Box>
	</Box>
);

export default QuotedMessageItem;
