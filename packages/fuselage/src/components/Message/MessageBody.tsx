import type { HTMLAttributes } from 'react';

import { cx, cxx } from '../../helpers/composeClassNames';
import { Box } from '../Box';

export type MessageBodyProps = Omit<HTMLAttributes<HTMLDivElement>, 'is'> & {
	/**
	 * Cuts the body at two lines, as in list previews.
	 */
	clamp?: 2;
};

const MessageBody = ({ clamp, className, ...props }: MessageBodyProps) => (
	<Box is='div' {...props} className={cx(cxx('rcx-message-body')({ clamp: !!clamp }), className)} />
);

export default MessageBody;
