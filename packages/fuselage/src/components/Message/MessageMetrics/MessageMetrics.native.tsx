import type { HTMLAttributes } from 'react';

import { Box } from '../../Box';

export type MessageMetricsProps = HTMLAttributes<HTMLDivElement>;

const MessageMetrics = ({ className: _className, ...props }: MessageMetricsProps) => (
	<Box {...props} flexDirection='row' flexWrap='wrap' alignItems='center' gap='x4' mbs='x4' />
);

export default MessageMetrics;
