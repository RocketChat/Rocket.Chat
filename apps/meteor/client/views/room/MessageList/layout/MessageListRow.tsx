import type { ReactNode } from 'react';

export type MessageListRowProps = {
	children: ReactNode;
};

/**
 * One item of the room's message list, for content that isn't a message row itself.
 */
const MessageListRow = ({ children }: MessageListRowProps) => <div role='listitem'>{children}</div>;

export default MessageListRow;
