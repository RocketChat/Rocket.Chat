import type { LocalVideoTrack } from 'livekit-client';
import { useEffect } from 'react';

import { useEffectProcessor, useFrameHeight } from './useEffectProcessor.js';

export const useBlurFollowsFrameHeight = (track: LocalVideoTrack | undefined) => {
	const { processor, effect } = useEffectProcessor(track);
	const frameHeight = useFrameHeight(track);

	// `effect` too: a resolution change during a switch is caught up once the switch is in place.
	useEffect(() => {
		void processor?.matchFrameHeight(frameHeight).catch(() => undefined);
	}, [processor, effect, frameHeight]);
};
