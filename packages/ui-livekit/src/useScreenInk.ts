import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { ScreenInk } from '@rocket.chat/ui-conference/window';
import type { LocalParticipant, RemoteParticipant, RemoteTrackPublication, Room } from 'livekit-client';
import { RoomEvent, Track } from 'livekit-client';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { InkBySharer, InkMessage } from './callDataProtocol.js';
import { applyInk, dropInk, encodeMessage, parseMessage } from './callDataProtocol.js';

/**
 * What sharers draw over their screens, carried over the room's data channel. A drawing lasts as long as its share.
 *
 * Ink is filed under whoever sent it and shown only over that person's screen, so nobody draws on a screen that is
 * not theirs. The data channel does not replay, so the sharer sends their drawing again to whoever connects later.
 */
export const useScreenInk = (room: Room, localParticipant: LocalParticipant, sharing: boolean): ScreenInk => {
	const [shapes, setShapes] = useState<InkBySharer>({});

	const send = useCallback(
		(message: InkMessage, destinationIdentities?: string[]) => {
			void localParticipant.publishData(encodeMessage(message), { reliable: true, destinationIdentities }).catch((err: unknown) => {
				console.warn('ink publish failed', err);
			});
		},
		[localParticipant],
	);

	const sendDrawingTo = useStableCallback((participant: RemoteParticipant) => {
		shapes[localParticipant.identity]?.forEach((shape) => send({ type: 'ink', op: 'draw', shape }, [participant.identity]));
	});

	useEffect(() => {
		const onData = (payload: Uint8Array, participant?: RemoteParticipant) => {
			const message = parseMessage(payload);
			if (message?.type !== 'ink' || !participant) return;
			// What a share's end left on its way must not be there for that person's next share.
			if (!participant.getTrackPublication(Track.Source.ScreenShare)) return;
			setShapes((ink) => applyInk(ink, participant.identity, message));
		};
		const onTrackUnpublished = (publication: RemoteTrackPublication, participant: RemoteParticipant) => {
			if (publication.source !== Track.Source.ScreenShare) return;
			setShapes((ink) => dropInk(ink, participant.identity));
		};
		room.on(RoomEvent.DataReceived, onData);
		room.on(RoomEvent.TrackUnpublished, onTrackUnpublished);
		room.on(RoomEvent.ParticipantConnected, sendDrawingTo);
		return () => {
			room.off(RoomEvent.DataReceived, onData);
			room.off(RoomEvent.TrackUnpublished, onTrackUnpublished);
			room.off(RoomEvent.ParticipantConnected, sendDrawingTo);
		};
	}, [room, sendDrawingTo]);

	useEffect(() => {
		if (!sharing) {
			setShapes((ink) => dropInk(ink, localParticipant.identity));
		}
	}, [sharing, localParticipant]);

	return useMemo((): ScreenInk => {
		// Applied here at once: LiveKit does not deliver our own messages back to us.
		const change = (message: InkMessage) => {
			setShapes((ink) => applyInk(ink, localParticipant.identity, message));
			send(message);
		};

		return {
			shapes,
			draw: (shape) => change({ type: 'ink', op: 'draw', shape }),
			erase: (id) => change({ type: 'ink', op: 'erase', id }),
			clear: () => change({ type: 'ink', op: 'clear' }),
		};
	}, [shapes, localParticipant, send]);
};
