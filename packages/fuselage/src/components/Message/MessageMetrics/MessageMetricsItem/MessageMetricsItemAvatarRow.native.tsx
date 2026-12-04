import type { HTMLAttributes } from 'react';

import { Box } from '../../../Box';

export type MessageMetricsItemProps = HTMLAttributes<HTMLDivElement>;

const MessageMetricsItemAvatarRow = ({ className: _className, ...props }: MessageMetricsItemProps) => (
	<Box {...props} flexDirection='row' alignItems='center' />
);

export default MessageMetricsItemAvatarRow;
