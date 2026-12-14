import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type ContactDetailRowProps = Pick<ComponentProps<typeof Box>, 'is' | 'aria-labelledby'> & {
	icon: ReactNode;
	children: ReactNode;
	/** Controls at the end of the row, such as copying the value. */
	actions?: ReactNode;
};

/**
 * One of a contact's addresses, such as an email or a phone number, led by its icon and followed by what can be done with it.
 */
const ContactDetailRow = ({ icon, children, actions, ...props }: ContactDetailRowProps) => (
	<Box display='flex' alignItems='center' gap='x8' {...props}>
		{icon}
		<Box is='p' fontScale='p2' flexGrow={1} withTruncatedText>
			{children}
		</Box>
		{actions}
	</Box>
);

export default ContactDetailRow;
