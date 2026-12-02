import type { HTMLAttributes, ReactNode } from 'react';

import { Box } from '../../Box';

export type ThreadMessageOriginProps = {
	children?: ReactNode;
	system?: boolean;
} & HTMLAttributes<HTMLDivElement>;

const ThreadMessageOrigin = ({ children, system: _system, className: _className, ...props }: ThreadMessageOriginProps) => (
	<Box {...props} flexDirection='row' alignItems='center' flexShrink={1} minWidth={0}>
		{children}
	</Box>
);

export default ThreadMessageOrigin;
