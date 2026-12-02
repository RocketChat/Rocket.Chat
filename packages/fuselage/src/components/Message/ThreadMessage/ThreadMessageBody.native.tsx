import type { HTMLAttributes, ReactNode } from 'react';

import { Box } from '../../Box';

export type ThreadMessageBodyProps = {
	children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

const ThreadMessageBody = ({ className: _className, ...props }: ThreadMessageBodyProps) => (
	<Box {...props} fontScale='p2' color='default' flexShrink={1} numberOfLines={2} />
);

export default ThreadMessageBody;
