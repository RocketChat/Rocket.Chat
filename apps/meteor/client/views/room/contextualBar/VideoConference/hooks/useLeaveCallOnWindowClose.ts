import { useEndpoint, useSetting } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useRef } from 'react';

import { callHolderIn } from '../../../../conference/lib/callWindow';

/** How often to look at the call window. Cheap, and a second's delay in ending a call nobody is in is nothing. */
const POLL_INTERVAL = 1_000;

/**
 * Reports leaving a call when its window disappears without saying so itself.
 *
 * Returns a watch over one call at a time: starting the next drops the last, and there is nothing to watch
 * without a call window of ours. See [the feature
 * doc](../../../../../../../../docs/features/video-conference-persistent-chat/README.md#the-window-that-opened-the-call-watches-it).
 */
export const useLeaveCallOnWindowClose = () => {
	const leaveCall = useEndpoint('POST', '/v1/video-conference.leave');
	const conferenceWindowEnabled = useSetting('VideoConf_Conference_Window_Enabled', false);
	const watching = useRef<ReturnType<typeof setInterval>>(undefined);
	const watchedCall = useRef<string>(undefined);
	const heldElsewhere = useRef(false);

	const stop = useCallback(() => {
		clearInterval(watching.current);
		watching.current = undefined;
		watchedCall.current = undefined;
		heldElsewhere.current = false;
	}, []);

	// A call held somewhere else is not left by the window that lost it going away.
	useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			const holder = callHolderIn(event);

			if (holder && holder.callId === watchedCall.current) {
				heldElsewhere.current = holder.elsewhere;
			}
		};

		window.addEventListener('message', onMessage);

		return () => window.removeEventListener('message', onMessage);
	}, [stop]);

	// Not on unmount of whatever is watching: the main app reloading or navigating away is not the call window
	// closing, and the call window is deliberately outliving both.
	useEffect(() => stop, [stop]);

	return useCallback(
		(callId: string, target: Window | null | undefined) => {
			// Asking for a call again only focuses its window, which says nothing new about where the call is held.
			const stillHeldElsewhere = watchedCall.current === callId && heldElsewhere.current;
			stop();

			// No window to watch: the desktop app manages its own, and a blocked popup never opened one.
			if (!target || !conferenceWindowEnabled) {
				return;
			}

			watchedCall.current = callId;
			heldElsewhere.current = stillHeldElsewhere;
			watching.current = setInterval(() => {
				if (!target.closed) {
					return;
				}

				const stillInTheCall = heldElsewhere.current;
				stop();

				if (!stillInTheCall) {
					void leaveCall({ callId }).catch(() => undefined);
				}
			}, POLL_INTERVAL);
		},
		[conferenceWindowEnabled, leaveCall, stop],
	);
};
