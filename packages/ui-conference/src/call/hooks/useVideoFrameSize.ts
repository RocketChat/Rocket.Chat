import type { RefCallback } from 'react';
import { useCallback, useState } from 'react';

import type { InkFrame } from '../lib/ink.js';

/** The size of the picture the video attached to the returned ref is playing. Null until its first frame is known. */
export const useVideoFrameSize = (): [ref: RefCallback<HTMLVideoElement>, frame: InkFrame | null] => {
	const [frame, setFrame] = useState<InkFrame | null>(null);

	const ref = useCallback((video: HTMLVideoElement) => {
		const update = () => {
			const { videoWidth: width, videoHeight: height } = video;
			setFrame((current) => {
				if (!width || !height) return null;
				return current?.width === width && current.height === height ? current : { width, height };
			});
		};
		update();
		// A shared window that is resized changes the picture's size mid-stream.
		video.addEventListener('loadedmetadata', update);
		video.addEventListener('resize', update);
		return () => {
			video.removeEventListener('loadedmetadata', update);
			video.removeEventListener('resize', update);
		};
	}, []);

	return [ref, frame];
};
