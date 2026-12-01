import { ClientSafeError } from '@rocket.chat/core-services';
import type { RateLimiterOptionsToCheck } from 'meteor/rate-limit';
import { RateLimiter } from 'meteor/rate-limit';

import type { RateLimiterOptions } from '../definition';

export type RouteRateLimiter = {
	rateLimiter: RateLimiter;
	options: RateLimiterOptions;
};

const rateLimiterDictionary: Record<string, RouteRateLimiter> = {};

export const getRouteRateLimiter = (route: string): RouteRateLimiter => rateLimiterDictionary[route];

export const hasRouteRateLimiter = (route: string): boolean => Object.hasOwn(rateLimiterDictionary, route);

/** Gives the route a limiter of its own, counting calls per client address; replaces the one it had. */
export const addRouteRateLimiter = (route: string, options: RateLimiterOptions): void => {
	rateLimiterDictionary[route] = {
		rateLimiter: new RateLimiter(),
		options,
	};
	const rateLimitRule = {
		IPAddr: (input: string) => input,
		route,
	};
	rateLimiterDictionary[route].rateLimiter.addRule(rateLimitRule, options.numRequestsAllowed as number, options.intervalTimeInMS as number);
};

/** Returns whether the route has a limiter whose options could be updated. */
export const updateRouteRateLimiterOptions = (route: string, numRequestsAllowed: number, intervalTimeInMS?: number): boolean => {
	if (!rateLimiterDictionary[route]) {
		return false;
	}
	rateLimiterDictionary[route].options.numRequestsAllowed = numRequestsAllowed ?? rateLimiterDictionary[route].options.numRequestsAllowed;
	rateLimiterDictionary[route].options.intervalTimeInMS = intervalTimeInMS ?? rateLimiterDictionary[route].options.intervalTimeInMS;
	return true;
};

/**
 * Counts a request against its route's limiter and sets the `X-RateLimit-*` headers on the response, throwing
 * `error-too-many-requests` once the client is over the limit.
 */
export const consumeRouteRateLimit = async (objectForRateLimitMatch: RateLimiterOptionsToCheck, response: Response): Promise<void> => {
	rateLimiterDictionary[objectForRateLimitMatch.route].rateLimiter.increment(objectForRateLimitMatch);
	const attemptResult = await rateLimiterDictionary[objectForRateLimitMatch.route].rateLimiter.check(objectForRateLimitMatch);
	const timeToResetAttempsInSeconds = Math.ceil(attemptResult.timeToReset / 1000);
	response.headers.set('X-RateLimit-Limit', String(rateLimiterDictionary[objectForRateLimitMatch.route].options.numRequestsAllowed ?? ''));
	response.headers.set('X-RateLimit-Remaining', String(attemptResult.numInvocationsLeft));
	response.headers.set('X-RateLimit-Reset', String(new Date().getTime() + attemptResult.timeToReset));

	if (!attemptResult.allowed) {
		throw new ClientSafeError(
			'error-too-many-requests',
			`Error, too many requests. Please slow down. You must wait ${timeToResetAttempsInSeconds} seconds before trying this endpoint again.`,
			{
				timeToReset: attemptResult.timeToReset,
				seconds: timeToResetAttempsInSeconds,
			},
		);
	}
};
