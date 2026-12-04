import type { ReactNode } from 'react';

import { Box } from '../../Box';

export type MessageGenericPreviewContentProps = {
	children?: ReactNode;
	thumb?: ReactNode;
};

const MessageGenericPreviewContent = ({ thumb, children }: MessageGenericPreviewContentProps) => (
	<Box className='rcx-message-generic-preview__content' is='div' flexDirection='row'>
		{thumb}
		<Box
			className='rcx-message-generic-preview__content-wrapper'
			is='div'
			flexDirection='column'
			justifyContent='center'
			flexGrow={1}
			paddingBlockStart='x8'
			paddingBlockEnd='x8'
			paddingInlineStart='x16'
			paddingInlineEnd='x16'
			minWidth={0}
		>
			{children}
		</Box>
	</Box>
);

export default MessageGenericPreviewContent;
