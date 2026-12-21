import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Meteor } from 'meteor/meteor';

import { executeClearOEmbedCache } from '../../cron/oembed';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { methodDeprecationLogger } from '../../lib/deprecationWarningLogger';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		OEmbedCacheCleanup(): { message: string };
	}
}

Meteor.methods<ServerMethods>({
	async OEmbedCacheCleanup() {
		methodDeprecationLogger.method('OEmbedCacheCleanup', '10.0.0', '/v1/oembedCache.clear');
		const uid = Meteor.userId();
		if (!uid || !(await hasPermissionAsync(uid, 'clear-oembed-cache'))) {
			throw new ClientSafeError('error-not-allowed', 'Not allowed', {
				method: 'OEmbedCacheCleanup',
			});
		}

		await executeClearOEmbedCache();
		return {
			message: 'cache_cleared',
		};
	},
});
