import type { HTMLAttributes, RefAttributes } from 'react';

import { Box } from '../../Box';

export type MessageReactionsProps = HTMLAttributes<HTMLDivElement> & RefAttributes<HTMLDivElement>;

function MessageReactions({ className: _className, ...props }: MessageReactionsProps) {
	return <Box {...props} flexDirection='row' flexWrap='wrap' gap='x4' mbs='x4' />;
}

export default MessageReactions;
