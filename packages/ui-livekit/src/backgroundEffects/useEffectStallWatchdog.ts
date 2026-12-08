import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { LocalVideoTrack } from 'livekit-client';
import { useEffect } from 'react';

import { logEffectFailure } from './effectDiagnostics.js';
import { EFFECT_STALL_LIMIT_MS, forgetProcessor } from './effectProcessor.js';
import { useEffectProcessor } from './useEffectProcessor.js';

/**
 * When a camera's effect stops producing frames, calls `onStalled`, which resolves once the camera is off, and only then
 * takes the processor off it: until the camera is off, the stalled processor is what keeps it from sending anything.
 */
export const useEffectStallWatchdog = (track: LocalVideoTrack | undefined, watching: boolean, onStalled: () => Promise<void>) => {
	const { processor } = useEffectProcessor(track);
	const stalled = useStableCallback(onStalled);

	useEffect(() => {
		if (!watching || !track || !processor) {
			return;
		}
		return processor.watchStall(
			() => track.isMuted,
			() => {
				logEffectFailure(`the ${processor.effect.kind} effect stalled`, new Error(`No frame for over ${EFFECT_STALL_LIMIT_MS}ms`), track);
				void stalled().then(
					async () => {
						forgetProcessor(track);
						await track.stopProcessor().catch(() => undefined);
					},
					(err: unknown) => logEffectFailure('the camera could not be turned off after its effect stalled', err, track),
				);
			},
		);
	}, [watching, track, processor, stalled]);
};
