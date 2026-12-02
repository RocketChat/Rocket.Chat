import type { HTMLAttributes } from 'react';

import { cx } from '../../helpers/composeClassNames';
import { Box } from '../Box';

export type MessageNameProps = HTMLAttributes<HTMLSpanElement>;

const MessageName = ({ className, ...props }: MessageNameProps) => (
	<Box is='span' {...props} className={cx('rcx-message-header__name', className)} />
);

export default MessageName;
