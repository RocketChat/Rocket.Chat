import type { HTMLAttributes, ReactNode } from 'react';

import { Box } from '../../Box';

export type ThreadMessageContainerProps = {
	children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

const ThreadMessageContainer = ({ className: _className, ...props }: ThreadMessageContainerProps) => (
	<Box {...props} flexDirection='column' flexGrow={1} flexShrink={1} minWidth={0} />
);

export default ThreadMessageContainer;
