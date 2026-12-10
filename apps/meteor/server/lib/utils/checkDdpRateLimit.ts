import { ClientSafeError } from '@rocket.chat/core-services';

import type { DdpCall } from '../rateLimiting/ddpRateLimiter';
import { ddpRateLimiter } from '../rateLimiting/ddpRateLimiter';

/**
 * Counts a method call or subscription against the DDP rate limits, throwing `too-many-requests` once the caller is over them.
 */
export const checkDdpRateLimit = (input: DdpCall): void => {
	const { allowed, timeToReset } = ddpRateLimiter.consume(input);
	if (!allowed) {
		throw new ClientSafeError(
			'too-many-requests',
			`Error, too many requests. Please slow down. You must wait ${Math.ceil(timeToReset / 1000)} seconds before trying again.`,
			{ timeToReset },
		);
	}
};
