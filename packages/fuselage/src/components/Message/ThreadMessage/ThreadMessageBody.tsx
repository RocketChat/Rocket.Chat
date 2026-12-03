import type { HTMLAttributes, ReactNode } from 'react';

import { cx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';

export type ThreadMessageBodyProps = {
	children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

const ThreadMessageBody = ({ className, ...props }: ThreadMessageBodyProps) => (
	<Box className={cx('rcx-message-thread__message', className)} {...props} is='div' fontScale='p2' color='default' flexShrink={1} />
);

export default ThreadMessageBody;
