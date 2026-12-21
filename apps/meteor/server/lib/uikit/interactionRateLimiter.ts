import type { Request, RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';

import { settings } from '../../settings';

let limiter: RequestHandler | undefined;

const visitorIdOf = (req: Request): string | undefined => {
	const { visitor } = (req.body ?? {}) as { visitor?: { id?: unknown } };
	return typeof visitor?.id === 'string' ? visitor.id : undefined;
};

const buildLimiter = (): RequestHandler =>
	rateLimit({
		windowMs: settings.get('API_Enable_Rate_Limiter_Limit_Time_Default'),
		// 60 times the default API limit: block interactions are chatty (around 10 per second).
		max: settings.get<number>('API_Enable_Rate_Limiter_Limit_Calls_Default') * 60,
		keyGenerator: (req: Request) => req.user?._id ?? visitorIdOf(req) ?? req.ip ?? '',
		skip: () =>
			settings.get('API_Enable_Rate_Limiter') !== true ||
			(process.env.NODE_ENV === 'development' && settings.get('API_Enable_Rate_Limiter_Dev') !== true),
	});

/**
 * Limits UiKit interactions, those of core apps and of apps alike, per user or visitor. It is built on the first request, once the settings are loaded, so the
 * route can use it from the moment it is registered instead of from a later startup step.
 */
export const uiKitInteractionRateLimiter: RequestHandler = (req, res, next) => {
	limiter ??= buildLimiter();
	return limiter(req, res, next);
};
