import { RateLimiter } from './RateLimiter';

export type DdpCall = {
	type: string;
	name: string;
	userId: string | null | undefined;
	connectionId: string;
	clientAddress: string | undefined;
};

export const ddpRateLimiter = new RateLimiter<DdpCall>();

const accountMethods = ['login', 'createUser', 'resetPassword', 'forgotPassword'];

ddpRateLimiter.addRule({
	match: {
		type: 'method',
		name: (name) => accountMethods.includes(name),
		connectionId: () => true,
	},
	numRequestsAllowed: 5,
	intervalTime: 10_000,
});

const methodsWithOwnLimit = new Set<string>();

/** Limits each user's calls to the method, which then no longer counts against the per-method limits of the settings. */
export const limitMethodPerUser = (name: string, numRequestsAllowed: number, intervalTime: number): void => {
	methodsWithOwnLimit.add(name);
	ddpRateLimiter.addRule({
		match: { type: 'method', name, userId: () => true },
		numRequestsAllowed,
		intervalTime,
	});
};

export const hasOwnLimit = (name: string): boolean => methodsWithOwnLimit.has(name);
