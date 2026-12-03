import type { HTMLAttributes } from 'react';

import { cx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';

export type MessageSystemBodyProps = HTMLAttributes<HTMLDivElement>;

const MessageSystemBody = ({ className, ...props }: MessageSystemBodyProps) => (
	<Box className={cx('rcx-message-system__body', className)} {...props} is='div' fontScale='p2' color='default' flexShrink={1} />
);

export default MessageSystemBody;
