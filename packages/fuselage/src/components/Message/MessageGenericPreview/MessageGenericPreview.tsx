import type { HTMLAttributes } from 'react';

import { cx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';

export type MessageGenericPreviewProps = HTMLAttributes<HTMLDivElement>;

const MessageGenericPreview = ({ className, ...props }: MessageGenericPreviewProps) => (
	<Box
		className={cx('rcx-message-generic-preview', className)}
		{...props}
		is='div'
		flexDirection='column'
		overflow='hidden'
		borderWidth='default'
		borderColor='extra-light'
		borderRadius='medium'
		backgroundColor='surface-tint'
	/>
);

export default MessageGenericPreview;
