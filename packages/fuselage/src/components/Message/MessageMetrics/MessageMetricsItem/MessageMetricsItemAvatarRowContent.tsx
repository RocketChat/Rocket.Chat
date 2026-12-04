import type { HTMLAttributes } from 'react';

import { prependClassName } from '../../../../helpers/prependClassName';
import { Box } from '../../../Box';

export type MessageMetricsItemAvatarRowContentProps = HTMLAttributes<HTMLDivElement>;

const MessageMetricsItemAvatarRowContent = ({ className, ...props }: MessageMetricsItemAvatarRowContentProps) => (
	<Box
		className={prependClassName(className, 'rcx-message-metrics__avatar-row__content')}
		{...props}
		is='div'
		flexDirection='row'
		alignItems='center'
	/>
);

export default MessageMetricsItemAvatarRowContent;
