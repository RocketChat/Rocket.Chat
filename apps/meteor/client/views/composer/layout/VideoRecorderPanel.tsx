import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type VideoRecorderPanelProps = {
	children: ReactNode;
};

/**
 * The camera preview and its controls, stacked inside the video recorder's popover.
 */
const VideoRecorderPanel = ({ children }: VideoRecorderPanelProps) => (
	<Box display='flex' flexDirection='column' gap='x4' padding='x4'>
		{children}
	</Box>
);

export default VideoRecorderPanel;
