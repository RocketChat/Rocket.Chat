import { Presence } from '@rocket.chat/core-services';
import { UserStatus } from '@rocket.chat/core-typings';
import type { Session } from '@rocket.chat/ddp-server';

import { ddpServer } from '../../lib/realtime/ddpServer';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		'UserPresence:online'(): boolean | undefined;
		'UserPresence:away'(): boolean | undefined;
	}
}

// TODO: deprecate
ddpServer.methods({
	'UserPresence:online'(this: Session) {
		const { userId, connection } = this;
		if (!userId) {
			return;
		}
		return Presence.setConnectionStatus(userId, UserStatus.ONLINE, connection.id);
	},
	'UserPresence:away'(this: Session) {
		const { userId, connection } = this;
		if (!userId) {
			return;
		}
		return Presence.setConnectionStatus(userId, UserStatus.AWAY, connection.id);
	},
});
