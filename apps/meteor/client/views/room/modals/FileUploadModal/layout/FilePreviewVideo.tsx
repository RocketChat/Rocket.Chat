import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type FilePreviewVideoProps = {
	/** The `source` elements, and the text shown when the browser can't play them. */
	children: ReactNode;
};

/**
 * A video preview with the browser's controls, as wide as the preview area.
 */
const FilePreviewVideo = ({ children }: FilePreviewVideoProps) => (
	<Box is='video' width='full' controls>
		{children}
	</Box>
);

export default FilePreviewVideo;
