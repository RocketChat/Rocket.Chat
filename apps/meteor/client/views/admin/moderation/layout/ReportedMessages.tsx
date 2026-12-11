import { Box } from '@rocket.chat/fuselage';
import { ContextualbarScrollableContent } from '@rocket.chat/ui-client';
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
	<ContextualbarScrollableContent padding={0} gap={0}>
		{notices && (
			<Box display='flex' flexDirection='column' gap='x8' padding='x24'>
				{notices}
			</Box>
		)}
		{children}
	</ContextualbarScrollableContent>
);

export default ReportedMessages;
