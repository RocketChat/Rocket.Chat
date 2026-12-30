import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type MessageListNoticeProps = {
	children: ReactNode;
};

/**
 * Centers a short notice between the messages, such as the start of the conversation or the retention policy.
 */
const MessageListNotice = ({ children }: MessageListNoticeProps) => (
	<Box display='flex' justifyContent='center' paddingInline='x20' marginBlock='x8'>
		{children}
	</Box>
);

export default MessageListNotice;
