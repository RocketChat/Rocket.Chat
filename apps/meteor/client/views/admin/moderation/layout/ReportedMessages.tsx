import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ReportedMessagesProps = {
	/** Callouts about the messages, above them. */
	notices?: ReactNode;
	children: ReactNode;
};

/**
 * A user's reported messages, edge to edge under the notices about them, scrolling together.
 */
const ReportedMessages = ({ notices, children }: ReportedMessagesProps) => (
	<Box display='flex' flexDirection='column' width='full' height='full' overflowY='auto' overflowX='hidden'>
		{notices && (
			<Box display='flex' flexDirection='column' gap='x8' padding='x24'>
				{notices}
			</Box>
		)}
		{children}
	</Box>
);

export default ReportedMessages;
