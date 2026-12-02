import type { HTMLAttributes, ReactNode } from 'react';

import { Box } from '../../Box';

export type MessageGenericPreviewDescriptionProps = {
	children?: ReactNode;
	clamp?: boolean;
} & HTMLAttributes<HTMLDivElement>;

const MessageGenericPreviewDescription = ({ children, clamp = false, className: _className, ...props }: MessageGenericPreviewDescriptionProps) => (
	<Box {...props} fontScale='c1' color='default' mbe='x4' {...(clamp && { numberOfLines: 2 })}>
		{children}
	</Box>
);

export default MessageGenericPreviewDescription;
