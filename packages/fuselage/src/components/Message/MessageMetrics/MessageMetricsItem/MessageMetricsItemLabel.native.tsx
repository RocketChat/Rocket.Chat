import type { HTMLAttributes } from 'react';

import { Box } from '../../../Box';

export type MessageMetricsItemLabelProps = HTMLAttributes<HTMLDivElement>;

const MessageMetricsItemLabel = ({ className: _className, ...props }: MessageMetricsItemLabelProps) => (
	<Box {...props} fontScale='micro' color='secondary-info' />
);

export default MessageMetricsItemLabel;
