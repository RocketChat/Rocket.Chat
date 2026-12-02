import type { HTMLAttributes } from 'react';

import { Box } from '../../../Box';

export type MessageMetricsItemAvatarRowContentProps = HTMLAttributes<HTMLDivElement>;

const MessageMetricsItemAvatarRowContent = ({ className: _className, ...props }: MessageMetricsItemAvatarRowContentProps) => (
	<Box {...props} flexDirection='row' alignItems='center' />
);

export default MessageMetricsItemAvatarRowContent;
