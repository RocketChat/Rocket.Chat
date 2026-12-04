import type { HTMLAttributes } from 'react';

import { cx } from '../../helpers/composeClassNames';
import { Box } from '../Box';

export type MessageUsernameProps = Omit<HTMLAttributes<HTMLSpanElement>, 'is'>;

const MessageUsername = ({ className, ...props }: MessageUsernameProps) => (
	<Box is='span' {...props} className={cx('rcx-message-header__username', className)} />
);

export default MessageUsername;
