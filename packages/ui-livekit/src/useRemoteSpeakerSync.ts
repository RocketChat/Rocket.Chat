import type { Room } from 'livekit-client';
import { useEffect, useState } from 'react';

import type { RemoteSFUConnection } from './callConnections.js';

/**
 * Plays what the other SFUs carry through the speaker the call is on. One switch at a time per room, in the order
 * asked, as on the call's own room: a slow switch finishing last would leave that room on an older speaker.
 */
export const useRemoteSpeakerSync = (remoteSFUs: readonly RemoteSFUConnection[], speakerId: string | undefined) => {
	const [switches] = useState(() => new WeakMap<Room, Promise<unknown>>());

	useEffect(() => {
		if (!speakerId) return;
		remoteSFUs.forEach(({ room }) => {
			const next = (switches.get(room) ?? Promise.resolve())
				.then(() => room.switchActiveDevice('audiooutput', speakerId))
				.catch((err: unknown) => console.warn('audiooutput switch failed', err));
			switches.set(room, next);
		});
	}, [remoteSFUs, speakerId, switches]);
};
