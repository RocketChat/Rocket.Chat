import type { HTMLAttributes, ReactNode } from 'react';

import { cx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';

export type MessageGenericPreviewFooterProps = {
	children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

const MessageGenericPreviewFooter = ({ children, className, ...props }: MessageGenericPreviewFooterProps) => (
	<Box
		className={cx('rcx-message-generic-preview__footer', className)}
		{...props}
		is='div'
		fontScale='c1'
		color='secondary-info'
		withTruncatedText
	>
		{children}
	</Box>
);

export default MessageGenericPreviewFooter;
