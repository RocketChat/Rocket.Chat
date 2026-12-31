import type { IUser } from '@rocket.chat/core-typings';

import { RateLimiter } from '../../../../server/lib/rateLimiting/RateLimiter';

/** A user needs one token per other homeserver's SFU in their call, and again each time a connection to one reopens. */
export const FEDERATED_TOKENS_PER_USER = { numRequestsAllowed: 30, intervalTimeInMS: 60_000 } as const;

/**
 * Every user behind one address together, as in an office: far above one user's allowance, so a busy call on one
 * network still gets its tokens, while one address still cannot ask without end.
 */
export const FEDERATED_TOKENS_PER_ADDRESS = { numRequestsAllowed: 300, intervalTimeInMS: 60_000 } as const;

const perUser = new RateLimiter<{ userId: string }>();
perUser.addRule({
	match: { userId: (userId) => Boolean(userId) },
	numRequestsAllowed: FEDERATED_TOKENS_PER_USER.numRequestsAllowed,
	intervalTime: FEDERATED_TOKENS_PER_USER.intervalTimeInMS,
});

/** Counts a federated-token request against its user's own allowance, so users sharing an address do not share it. */
export const consumeFederatedTokenAllowance = (userId: IUser['_id']): { allowed: boolean; timeToReset: number } => {
	const { allowed, timeToReset } = perUser.consume({ userId });
	return { allowed, timeToReset };
};
