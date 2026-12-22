import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type FilePreviewFrameProps = {
	children: ReactNode;
};

/**
 * The area above the upload form that shows the file, centred and never taller than 360px.
 */
const FilePreviewFrame = ({ children }: FilePreviewFrameProps) => (
	<Box display='flex' maxHeight='x360' width='full' justifyContent='center' alignContent='center'>
		{children}
	</Box>
);

export default FilePreviewFrame;
