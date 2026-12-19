import type { RemoteParticipant } from 'livekit-client';
import { RoomEvent } from 'livekit-client';
import { useMemo, useSyncExternalStore } from 'react';

import type { RemoteSFUConnection } from './callConnections.js';

/** After any of these, a connection's participants, or the tracks they have subscribed for us, read differently. */
const PARTICIPANT_EVENTS = [
	RoomEvent.ConnectionStateChanged,
	RoomEvent.ParticipantConnected,
	RoomEvent.ParticipantDisconnected,
	RoomEvent.TrackSubscribed,
	RoomEvent.TrackUnsubscribed,
	RoomEvent.TrackMuted,
	RoomEvent.TrackUnmuted,
] as const;

export type RemoteSFUParticipant = { connection: RemoteSFUConnection; participant: RemoteParticipant };

const participantsOf = (connections: readonly RemoteSFUConnection[]): RemoteSFUParticipant[] =>
	connections.flatMap((connection) => [...connection.room.remoteParticipants.values()].map((participant) => ({ connection, participant })));

/** Everyone the remote SFU connections carry, read again whenever any of them arrives, leaves or changes what they publish. */
export const useRemoteSFUParticipants = (connections: readonly RemoteSFUConnection[]): RemoteSFUParticipant[] => {
	const store = useMemo(() => {
		let snapshot = participantsOf(connections);

		return {
			subscribe: (onChange: () => void) => {
				const refresh = () => {
					snapshot = participantsOf(connections);
					onChange();
				};
				// Whatever changed between reading the snapshot and listening, an arrival or a track, shows up on the check React
				// makes after subscribing.
				snapshot = participantsOf(connections);
				connections.forEach(({ room }) => PARTICIPANT_EVENTS.forEach((event) => room.on(event, refresh)));
				return () => {
					connections.forEach(({ room }) => PARTICIPANT_EVENTS.forEach((event) => room.off(event, refresh)));
				};
			},
			getSnapshot: () => snapshot,
		};
	}, [connections]);

	return useSyncExternalStore(store.subscribe, store.getSnapshot);
};
