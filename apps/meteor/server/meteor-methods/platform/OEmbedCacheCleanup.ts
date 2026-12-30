import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';

import { executeClearOEmbedCache } from '../../cron/oembed';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { methodDeprecationLogger } from '../../lib/deprecationWarningLogger';
import { registerMethods } from '../../lib/methods/invokeMethod';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		OEmbedCacheCleanup(): { message: string };
	}
}

registerMethods<ServerMethods>({
	async OEmbedCacheCleanup() {
		methodDeprecationLogger.method('OEmbedCacheCleanup', '10.0.0', '/v1/oembedCache.clear');
		const uid = this.userId;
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
