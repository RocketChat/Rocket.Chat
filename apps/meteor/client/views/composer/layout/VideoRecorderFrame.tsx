import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

const mirroredStyle = css`
	transform: scaleX(-1);
	filter: FlipH;
	@media (max-width: 500px) {
		& > video {
			width: 100%;
			height: 100%;
		}
	}
`;

export type VideoRecorderFrameProps = {
	children: ReactNode;
};

/**
 * The camera preview, mirrored so it moves like a reflection, filling the panel on narrow screens.
 */
const VideoRecorderFrame = ({ children }: VideoRecorderFrameProps) => (
	<Box className={mirroredStyle} overflow='hidden' height={240} borderRadius='medium'>
		{children}
	</Box>
);

export default VideoRecorderFrame;
