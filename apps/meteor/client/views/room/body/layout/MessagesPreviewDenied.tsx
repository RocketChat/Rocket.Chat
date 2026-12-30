import type { ReactNode } from 'react';

export type MessagesPreviewDeniedProps = {
	children: ReactNode;
};

/**
 * Tells someone who can't preview the room that they must join to read its messages, in the legacy room styles.
 */
const MessagesPreviewDenied = ({ children }: MessagesPreviewDeniedProps) => (
	<div className='content room-not-found error-color'>
		<div>{children}</div>
	</div>
);

export default MessagesPreviewDenied;
