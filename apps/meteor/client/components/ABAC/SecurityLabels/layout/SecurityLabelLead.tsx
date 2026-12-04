import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type SecurityLabelLeadProps = {
	/** The security label tag */
	children: ReactNode;
	/** Whether the tag stands on a line of its own, for a message with no text to lead */
	alone?: boolean;
};

/**
 * Puts a security label tag at the start of the first line of a message's text, which wraps after and under it.
 */
const SecurityLabelLead = ({ children, alone = false }: SecurityLabelLeadProps) =>
	alone ? (
		<Box display='flex' marginBlockStart='x2'>
			{children}
		</Box>
	) : (
		<Box is='span' display='flex' marginBlockStart='x2' marginInlineEnd='x4' style={{ float: 'inline-start' }}>
			{children}
		</Box>
	);

export default SecurityLabelLead;
