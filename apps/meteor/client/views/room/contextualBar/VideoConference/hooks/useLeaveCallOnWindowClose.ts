import { useEndpoint, useSetting } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useRef } from 'react';

import { movedCallIn } from '../../../../conference/lib/callWindow';

/** How often to look at the call window. Cheap, and a second's delay in ending a call nobody is in is nothing. */
const POLL_INTERVAL = 1_000;

/**
 * Reports leaving a call when its window disappears without saying so itself.
 *
 * Returns a watch over a call's window, one per call, and there is nothing to watch without a call window of
 * ours. See [the feature
 * doc](../../../../../../../../docs/features/video-conference-persistent-chat/README.md#the-window-that-opened-the-call-watches-it).
 */
export const useLeaveCallOnWindowClose = () => {
	const leaveCall = useEndpoint('POST', '/v1/video-conference.leave');
	const conferenceWindowEnabled = useSetting('VideoConf_Conference_Window_Enabled', false);
	const watching = useRef(new Map<string, ReturnType<typeof setInterval>>());

	const stop = useCallback((callId: string) => {
		clearInterval(watching.current.get(callId));
		watching.current.delete(callId);
	}, []);

	useEffect(() => {
		const watches = watching.current;

		return () => {
			watches.forEach((watch) => clearInterval(watch));
			watches.clear();
		};
	}, []);

	// A call held somewhere else is not left by the window that lost it going away.
	useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			const moved = movedCallIn(event);

			if (moved) {
				stop(moved);
			}
		};

		window.addEventListener('message', onMessage);

		return () => window.removeEventListener('message', onMessage);
	}, [stop]);

	return useCallback(
		(callId: string, target: Window | null | undefined) => {
			stop(callId);

			// No window to watch: the desktop app manages its own, and a blocked popup never opened one.
			if (!target || !conferenceWindowEnabled) {
				return;
			}

			watching.current.set(
				callId,
				setInterval(() => {
					if (!target.closed) {
						return;
					}

					stop(callId);
					void leaveCall({ callId }).catch(() => undefined);
				}, POLL_INTERVAL),
			);
		},
		[conferenceWindowEnabled, leaveCall, stop],
	);
};
