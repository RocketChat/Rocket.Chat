import { ClientSafeError, Presence } from '@rocket.chat/core-services';
import { UserStatus } from '@rocket.chat/core-typings';

import type { Server } from '../Server.js';

export function registerPresenceMethods(server: Server): void {
	server.methods({
		'UserPresence:online'() {
			const { userId, session } = this;
			if (!userId) {
				return;
			}
			return Presence.setConnectionStatus(userId, UserStatus.ONLINE, session);
		},
		'UserPresence:away'() {
			const { userId, session } = this;
			if (!userId) {
				return;
			}
			return Presence.setConnectionStatus(userId, UserStatus.AWAY, session);
		},
		'setUserStatus'(status, statusText) {
			const { userId } = this;
			if (!userId) {
				throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', { method: 'setUserStatus' });
			}
			return Presence.setOwnStatus(userId, status, statusText);
		},
	});
}
