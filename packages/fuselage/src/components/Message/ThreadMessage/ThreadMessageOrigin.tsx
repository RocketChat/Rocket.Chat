import type { HTMLAttributes, ReactNode } from 'react';

import { cx, cxx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';

export type ThreadMessageOriginProps = {
	children?: ReactNode;
	system?: boolean;
} & HTMLAttributes<HTMLDivElement>;

const ThreadMessageOrigin = ({ children, system, className, ...props }: ThreadMessageOriginProps) => (
	<Box
		className={cx(cxx('rcx-message-thread__origin')({ system: !!system }), className)}
		{...props}
		is='div'
		flexDirection='row'
		alignItems='center'
		flexShrink={1}
		minWidth={0}
	>
		{children}
	</Box>
);

export default ThreadMessageOrigin;
