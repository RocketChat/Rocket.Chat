import type { HTMLAttributes, ReactNode } from 'react';

import { cx, cxx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';

export type MessageGenericPreviewDescriptionProps = {
	children?: ReactNode;
	clamp?: boolean;
} & HTMLAttributes<HTMLDivElement>;

const MessageGenericPreviewDescription = ({ children, clamp = false, className, ...props }: MessageGenericPreviewDescriptionProps) => (
	<Box
		className={cx(cxx('rcx-message-generic-preview__description')({ clamp }), className)}
		{...props}
		is='div'
		fontScale='c1'
		color='default'
		marginBlockEnd='x4'
	>
		{children}
	</Box>
);

export default MessageGenericPreviewDescription;
