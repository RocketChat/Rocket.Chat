import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ContactSummaryProps = {
	children: ReactNode;
};

/**
 * The block above a contact's tabs: who the contact is and the warnings about them, inset like the panel's content.
 */
const ContactSummary = ({ children }: ContactSummaryProps) => (
	<Box display='flex' flexDirection='column' paddingInline='x24'>
		{children}
	</Box>
);

export default ContactSummary;
