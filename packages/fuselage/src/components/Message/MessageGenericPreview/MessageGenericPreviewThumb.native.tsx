import type { HTMLAttributes } from 'react';

import { Box } from '../../Box';

export type MessageGenericPreviewThumbProps = HTMLAttributes<HTMLDivElement>;

const MessageGenericPreviewThumb = ({ className: _className, ...props }: MessageGenericPreviewThumbProps) => (
	<Box {...props} width='x96' height='x96' flexShrink={0} overflow='hidden' />
);

export default MessageGenericPreviewThumb;
