import { StreamVideo } from '@rocket.chat/ui-media';

import { useVideoFrameSize } from '../hooks/useVideoFrameSize.js';
import type { ScreenShare } from '../lib/screenShares.js';
import ScreenInk from './ScreenInk.js';

export type ScreenPictureProps = {
	share: ScreenShare;
};

/** A shared screen with what its sharer drew over it. */
const ScreenPicture = ({ share }: ScreenPictureProps) => {
	const [frameRef, frame] = useVideoFrameSize();

	return (
		<>
			<StreamVideo ref={frameRef} stream={share.stream} fit='contain' />
			<ScreenInk share={share} frame={frame} />
		</>
	);
};

export default ScreenPicture;
