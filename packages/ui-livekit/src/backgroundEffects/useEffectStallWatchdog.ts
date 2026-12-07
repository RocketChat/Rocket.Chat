import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { LocalVideoTrack } from 'livekit-client';
import { useEffect } from 'react';

import { logEffectFailure } from './effectDiagnostics.js';
import { EFFECT_STALL_LIMIT_MS, forgetProcessor } from './effectProcessor.js';
import { useEffectProcessor } from './useEffectProcessor.js';

/** Takes the processor off a camera whose effect stops producing frames, then calls `onStalled`. */
export const useEffectStallWatchdog = (track: LocalVideoTrack | undefined, watching: boolean, onStalled: () => void) => {
	const { processor } = useEffectProcessor(track);
	const stalled = useStableCallback(onStalled);

	useEffect(() => {
		if (!watching || !track || !processor) {
			return;
		}
		return processor.watchStall(
			() => track.isMuted,
			() => {
				logEffectFailure(
					`the ${processor.effect.kind} effect stalled and was removed`,
					new Error(`No frame for over ${EFFECT_STALL_LIMIT_MS}ms`),
					track,
				);
				forgetProcessor(track);
				stalled();
				void track.stopProcessor().catch(() => undefined);
			},
		);
	}, [watching, track, processor, stalled]);
};
