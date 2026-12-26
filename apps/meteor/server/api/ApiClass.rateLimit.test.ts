import { after, before, describe, it, mock } from 'node:test';

import { createNodeServer, createRootApp, mountRouter } from '@rocket.chat/http-router';
import { ajv } from '@rocket.chat/rest-typings';
import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';

import type { APIClass } from './ApiClass';
import { hasRouteRateLimiter } from './lib/routeRateLimiters';

const mockSettingsStore = new Map<string, unknown>([
	['API_Enable_Rate_Limiter', true],
	['API_Enable_Rate_Limiter_Dev', true],
	['API_Enable_Rate_Limiter_Limit_Calls_Default', 10],
	['API_Enable_Rate_Limiter_Limit_Time_Default', 60000],
]);

let api: APIClass<'/api/v1'>;
let app: ReturnType<typeof createNodeServer>;
let defaultRateLimiterOptions: { numRequestsAllowed: number; intervalTimeInMS: number };
let savedTestMode: string | undefined;

const okResponse = ajv.compile<{ success: true }>({
	type: 'object',
	properties: { success: { const: true } },
	required: ['success'],
});

describe('APIClass rate limiter reload', () => {
	before(async () => {
		savedTestMode = process.env.TEST_MODE;
		delete process.env.TEST_MODE;

		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: { callAsync: sinon.stub() } } });
		mock.module('../lib/http/httpServer', { exports: { httpApp: createRootApp() } });
		mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts: { _accountData: {} as Record<string, unknown> } } });
		mock.module(require.resolve('meteor/ddp'), {
			exports: { DDP: { _CurrentInvocation: { withValue: (_invocation: unknown, run: () => unknown) => run() } } },
		});
		mock.module(require.resolve('meteor/ddp-common'), { exports: { DDPCommon: { MethodInvocation: sinon.stub() } } });
		mock.module('../../rocketchat.info', { exports: { Info: { version: '0.0.0' } } });
		mock.module('../settings', {
			exports: {
				settings: {
					get: (id: string) => mockSettingsStore.get(id),
					watch: sinon.stub(),
					watchMultiple: sinon.stub(),
					watchByRegex: sinon.stub(),
					getByRegexp: sinon.stub().returns([]),
				},
			},
		});
		mock.module('../lib/notifyListener', { exports: { notifyOnUserChangeAsync: sinon.stub() } });
		mock.module('./lib/getUserInfo', { exports: { getUserInfo: (u: unknown) => u } });

		await import('./api');
		const apiClassModule = await import('./ApiClass');
		defaultRateLimiterOptions = apiClassModule.defaultRateLimiterOptions;

		api = new apiClassModule.APIClass({ apiPath: 'api/', version: 'v1', useDefaultAuth: false, prettyJson: false });
		api.router.use(async (c, next) => {
			c.set('remoteAddress', '127.0.0.1');
			return next();
		});

		api.get(
			'rate-limit.default',
			{
				authRequired: false,
				response: { 200: okResponse },
			},
			async () => api.success(),
		);

		api.post(
			'rate-limit.custom',
			{
				authRequired: false,
				rateLimiterOptions: { numRequestsAllowed: 10, intervalTimeInMS: 60000 },
				response: { 200: okResponse },
			},
			async () => api.success(),
		);

		const root = createRootApp();
		mountRouter(root, api.router);
		app = createNodeServer(root);
	});

	after(() => {
		defaultRateLimiterOptions.numRequestsAllowed = 10;
		defaultRateLimiterOptions.intervalTimeInMS = 60000;
		if (savedTestMode === undefined) {
			delete process.env.TEST_MODE;
		} else {
			process.env.TEST_MODE = savedTestMode;
		}
		mock.restoreAll();
		sinon.restore();
	});

	it('replaces the real HTTP method rate limiter when default rate-limit options reload', async () => {
		defaultRateLimiterOptions.numRequestsAllowed = 2;
		api.reloadRoutesToRefreshRateLimiter();

		expect(hasRouteRateLimiter('/api/v1/rate-limit.defaultget')).to.be.true;
		expect(hasRouteRateLimiter('/api/v1/rate-limit.defaultaction')).to.be.false;
		expect(hasRouteRateLimiter('/api/v1/rate-limit.defaultlogger')).to.be.false;

		await request(app).get('/api/v1/rate-limit.default').expect(200);
		await request(app).get('/api/v1/rate-limit.default').expect(200);
		await request(app).get('/api/v1/rate-limit.default').expect(429);
	});

	it('enforces updated route-specific limits after updateRateLimiterDictionaryForRoute', async () => {
		api.updateRateLimiterDictionaryForRoute('/api/v1/rate-limit.custompost', 1, 60000);

		expect(hasRouteRateLimiter('/api/v1/rate-limit.custompost')).to.be.true;
		expect(hasRouteRateLimiter('/api/v1/rate-limit.customaction')).to.be.false;

		await request(app).post('/api/v1/rate-limit.custom').send({}).expect(200);
		await request(app).post('/api/v1/rate-limit.custom').send({}).expect(429);
	});
});
