import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Rooms, Users } from '@rocket.chat/models';

import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { methodDeprecationLogger } from '../../lib/deprecationWarningLogger';
import { registerMethods } from '../../lib/methods/invokeMethod';
import { settings } from '../../settings';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		removeSlackBridgeChannelLinks(): { message: string; params: unknown[] };
	}
}

registerMethods<ServerMethods>({
	async removeSlackBridgeChannelLinks() {
		methodDeprecationLogger.method('removeSlackBridgeChannelLinks', '10.0.0', '/v1/slackbridgeChannelLinks.remove');
		const user = this.userId ? await Users.findOneById(this.userId) : null;
		if (!user) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', {
				method: 'removeSlackBridgeChannelLinks',
			});
		}

		if (!(await hasPermissionAsync(user, 'remove-slackbridge-links'))) {
			throw new ClientSafeError('error-not-authorized', 'Not authorized', {
				method: 'removeSlackBridgeChannelLinks',
			});
		}

		if (settings.get('SlackBridge_Enabled') !== true) {
			throw new ClientSafeError('SlackBridge_disabled');
		}

		await Rooms.unsetAllImportIds();

		return {
			message: 'Slackbridge_channel_links_removed_successfully',
			params: [],
		};
	},
});
