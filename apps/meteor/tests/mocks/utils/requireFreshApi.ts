import { mock } from 'node:test';

import { requireFresh } from './requireFresh';

const dependencies = [
	'./ApiClass',
	'./api.helpers',
	'./v1/middlewares/permissions',
	'./v1/middlewares/authenticationHono',
	'./lib/getUserInfo',
	'./lib/routeRateLimiters',
	'../lib/shouldBreakInVersion',
	'../lib/utils/getURL',
	'../lib/utils/lib/getUserPreference',
	'../lib/statusVisibility/settings',
	'../lib/utils/createMeteorInvocation',
];

/** Initializes the API registry before loading a route against the suite's mocks. */
export function requireFreshApi<T>(from: NodeJS.Require, subject: string): T {
	const api = requireFresh<typeof import('../../../server/api/api')>(from, './api', ...dependencies);
	mock.module(from.resolve('./api'), { exports: api });
	return requireFresh<T>(from, subject, ...dependencies.filter((entry) => entry !== subject));
}
