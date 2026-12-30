import type { ReactNode } from 'react';

export type MessageListEdgeProps = {
	children?: ReactNode;
};

/**
 * The row at either end of the room's message list where older or newer messages load, in the legacy room styles.
 */
const MessageListEdge = ({ children }: MessageListEdgeProps) => (
	<div className='load-more' role='presentation'>
		{children}
	</div>
);

export default MessageListEdge;
