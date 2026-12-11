import { Presence } from '@rocket.chat/core-services';
import { UserStatus } from '@rocket.chat/core-typings';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { InstanceStatus } from '@rocket.chat/instance-status';
import { Meteor } from 'meteor/meteor';

import { isRunningMs } from '../../lib/isRunningMs';

// Under microservices this process tracks no sockets, so it has no connection records to restore.
const nodeId = isRunningMs() ? undefined : InstanceStatus.id();

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		'UserPresence:online'(): boolean | undefined;
		'UserPresence:away'(): boolean | undefined;
	}
}

Meteor.methods<ServerMethods>({
	'UserPresence:online'() {
		const { userId, connection } = this;
		if (!userId || !connection) {
			return;
		}
		return Presence.setConnectionStatus(userId, UserStatus.ONLINE, connection.id, nodeId);
	},
	'UserPresence:away'() {
		const { userId, connection } = this;
		if (!userId || !connection) {
			return;
		}
		return Presence.setConnectionStatus(userId, UserStatus.AWAY, connection.id, nodeId);
	},
});
