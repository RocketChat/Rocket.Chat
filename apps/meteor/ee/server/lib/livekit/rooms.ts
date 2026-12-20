import { serverFetch as fetch } from '@rocket.chat/server-fetch';

import { getLiveKitConfig } from './config';
import { createLiveKitAccessToken } from './token';

/** Closes a room on this server's LiveKit and disconnects whoever is in it. A room that is not open is not an error. */
export async function deleteLiveKitRoom(roomName: string): Promise<void> {
	const token = await createLiveKitAccessToken({ identity: 'rocket.chat', ttlSeconds: 60, grant: { roomCreate: true } });

	const response = await fetch(`${getLiveKitConfig().apiUrl}/twirp/livekit.RoomService/DeleteRoom`, {
		method: 'POST',
		headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ room: roomName }),
		// SECURITY: the address is the one an administrator configured for LiveKit's server API, commonly on a private network, never one a user supplies.
		ignoreSsrfValidation: true,
	});

	if (response.ok || response.status === 404) {
		return;
	}

	throw new Error(`LiveKit refused to close room ${roomName}: ${response.status}`);
}
