import type { HTMLAttributes } from 'react';

import { cx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';

export type MessageGenericPreviewThumbProps = HTMLAttributes<HTMLDivElement>;

const MessageGenericPreviewThumb = ({ className, ...props }: MessageGenericPreviewThumbProps) => (
	<Box
		className={cx('rcx-message-generic-preview__thumb', className)}
		{...props}
		is='div'
		width='x96'
		height='x96'
		flexShrink={0}
		overflow='hidden'
	/>
);

export default MessageGenericPreviewThumb;
