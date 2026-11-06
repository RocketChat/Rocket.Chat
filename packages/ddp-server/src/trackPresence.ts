import { Presence } from '@rocket.chat/core-services';

import type { ConnectionLifecycle } from './lifecycle.js';
import type { Session } from './Session.js';

/**
 * Keeps Presence in step with the logged-in sessions of node `nodeId`: a session's connection is added on login,
 * refreshed on activity, and removed on logout or disconnection.
 *
 * If Presence no longer has the connection of an active session, the websocket is closed so that the client
 * reconnects and logs in again.
 */
export const trackPresence = (lifecycle: ConnectionLifecycle, nodeId: string): void => {
	const removeConnection = ({ userId, connection }: Session): void => {
		if (!userId) {
			return;
		}
		void Presence.removeConnection(userId, connection.id, nodeId).catch((err) => {
			console.error('Error removing connection presence:', err);
		});
	};

	lifecycle.on('loggedIn', ({ userId, connection }) => {
		if (!userId) {
			return;
		}
		void Presence.newConnection(userId, connection.id, nodeId).catch((err) => {
			console.error('Error adding connection presence:', err);
		});
	});

	lifecycle.on('activity', async ({ userId, connection, ws }) => {
		if (!userId) {
			return;
		}
		try {
			const updated = await Presence.updateConnection(userId, connection.id);
			if (!updated) {
				ws.close();
			}
		} catch (err) {
			console.error('Error updating connection presence:', err);
		}
	});

	lifecycle.on('loggedOut', removeConnection);
	lifecycle.on('disconnected', removeConnection);
};
