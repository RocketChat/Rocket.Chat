import type { HTMLAttributes } from 'react';

import { Box } from '../../Box';

export type MessageGenericPreviewProps = HTMLAttributes<HTMLDivElement>;

const MessageGenericPreview = ({ className: _className, ...props }: MessageGenericPreviewProps) => (
	<Box {...props} flexDirection='column' overflow='hidden' borderWidth='default' borderColor='extra-light' borderRadius='medium' bg='tint' />
);

export default MessageGenericPreview;
