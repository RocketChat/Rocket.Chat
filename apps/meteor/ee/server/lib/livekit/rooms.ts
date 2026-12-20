import { serverFetch as fetch } from '@rocket.chat/server-fetch';

import { getLiveKitConfig } from './config';
import { createLiveKitAccessToken } from './token';

/** LiveKit's server API is served over HTTP from the address its clients reach over WebSocket. */
const apiUrlOf = (url: string): string => url.replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '');

/** Closes a room on this server's LiveKit and disconnects whoever is in it. A room that is not open is not an error. */
export async function deleteLiveKitRoom(roomName: string): Promise<void> {
	const token = await createLiveKitAccessToken({ identity: 'rocket.chat', ttlSeconds: 60, grant: { roomCreate: true } });

	const response = await fetch(`${apiUrlOf(getLiveKitConfig().url)}/twirp/livekit.RoomService/DeleteRoom`, {
		method: 'POST',
		headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ room: roomName }),
		// The address is the one an administrator configured for LiveKit, commonly on a private network.
		ignoreSsrfValidation: true,
	});

	if (response.ok || response.status === 404) {
		return;
	}

	throw new Error(`LiveKit refused to close room ${roomName}: ${response.status}`);
}
