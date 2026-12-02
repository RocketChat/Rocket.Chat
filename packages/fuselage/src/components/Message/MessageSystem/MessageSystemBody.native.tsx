import type { HTMLAttributes } from 'react';

import { Box } from '../../Box';

export type MessageSystemBodyProps = HTMLAttributes<HTMLDivElement>;

const MessageSystemBody = ({ className: _className, ...props }: MessageSystemBodyProps) => (
	<Box {...props} fontScale='p2' color='default' flexShrink={1} />
);

export default MessageSystemBody;
