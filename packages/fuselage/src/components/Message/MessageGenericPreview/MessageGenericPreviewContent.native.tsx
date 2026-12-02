import type { ReactNode } from 'react';

import { Box } from '../../Box';

export type MessageGenericPreviewContentProps = {
	children?: ReactNode;
	thumb?: ReactNode;
};

const MessageGenericPreviewContent = ({ thumb, children }: MessageGenericPreviewContentProps) => (
	<Box flexDirection='row'>
		{thumb}
		<Box flexDirection='column' justifyContent='center' flexGrow={1} pbs='x8' pbe='x8' pis='x16' pie='x16' minWidth={0}>
			{children}
		</Box>
	</Box>
);

export default MessageGenericPreviewContent;
