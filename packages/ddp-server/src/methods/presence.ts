import { Presence } from '@rocket.chat/core-services';
import { UserStatus } from '@rocket.chat/core-typings';

import type { Server } from '../Server';

export function registerPresenceMethods(server: Server, nodeId: string): void {
	server.methods({
		'UserPresence:online'() {
			const { userId, session } = this;
			if (!userId) {
				return;
			}
			return Presence.setConnectionStatus(userId, UserStatus.ONLINE, session, nodeId);
		},
		'UserPresence:away'() {
			const { userId, session } = this;
			if (!userId) {
				return;
			}
			return Presence.setConnectionStatus(userId, UserStatus.AWAY, session, nodeId);
		},
		'setUserStatus'(status, statusText) {
			const { userId } = this;
			if (!userId) {
				return;
			}
			return Presence.setStatus(userId, status, statusText);
		},
	});
}
