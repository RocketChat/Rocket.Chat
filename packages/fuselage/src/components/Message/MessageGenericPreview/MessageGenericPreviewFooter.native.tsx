import type { HTMLAttributes, ReactNode } from 'react';

import { Box } from '../../Box';

export type MessageGenericPreviewFooterProps = {
	children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

const MessageGenericPreviewFooter = ({ children, className: _className, ...props }: MessageGenericPreviewFooterProps) => (
	<Box {...props} fontScale='c1' color='secondary-info' numberOfLines={1}>
		{children}
	</Box>
);

export default MessageGenericPreviewFooter;
