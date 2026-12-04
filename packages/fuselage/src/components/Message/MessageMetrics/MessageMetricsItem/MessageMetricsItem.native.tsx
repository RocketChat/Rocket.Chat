import type { HTMLAttributes } from 'react';

import { Box } from '../../../Box';

export type MessageMetricsItemProps = HTMLAttributes<HTMLDivElement>;

const MessageMetricsItem = ({ className: _className, ...props }: MessageMetricsItemProps) => (
	<Box {...props} flexDirection='row' alignItems='center' gap='x4' />
);

export default MessageMetricsItem;
