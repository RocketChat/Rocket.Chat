import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type MessagesPreviewDeniedProps = {
	children: ReactNode;
};

/**
 * Tells someone who can't preview the room that they must join to read its messages.
 */
const MessagesPreviewDenied = ({ children }: MessagesPreviewDeniedProps) => (
	<Box display='flex' flexDirection='column' alignItems='center' justifyContent='center' textAlign='center' fontScale='h1'>
		{children}
	</Box>
);

export default MessagesPreviewDenied;
