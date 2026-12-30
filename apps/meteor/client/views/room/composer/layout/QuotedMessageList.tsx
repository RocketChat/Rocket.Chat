import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type QuotedMessageListProps = {
	children: ReactNode;
};

/**
 * The messages about to be quoted, above the message box, scrolling once they pass its maximum height.
 */
const QuotedMessageList = ({ children }: QuotedMessageListProps) => (
	<Box
		display='flex'
		flexDirection='column'
		gap='x4'
		paddingBlock='x4'
		marginBlockEnd='x8'
		position='relative'
		overflowY='auto'
		maxHeight='x256'
	>
		{children}
	</Box>
);

export default QuotedMessageList;
