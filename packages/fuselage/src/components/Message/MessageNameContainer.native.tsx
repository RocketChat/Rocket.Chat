import type { HTMLAttributes, RefAttributes } from 'react';

import { Box } from '../Box';

export type MessageNameContainerProps = HTMLAttributes<HTMLSpanElement> & RefAttributes<HTMLSpanElement>;

function MessageNameContainer({ className: _className, ...props }: MessageNameContainerProps) {
	return <Box is='span' {...props} flexDirection='row' alignItems='center' flexShrink={1} />;
}

export default MessageNameContainer;
