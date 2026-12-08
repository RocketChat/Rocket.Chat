import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { createNodeServer, createRootApp, mountRouter } from '@rocket.chat/http-router';
import Ajv from 'ajv';
import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';

import { requireFreshApi } from '../../tests/mocks/utils/requireFreshApi';

const mockSettingsStore = new Map<string, unknown>([['API_Enable_Rate_Limiter', false]]);

const ajv = new Ajv();

const successResponse = ajv.compile({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

// the shape the apps log endpoints declare for their 403: it does not allow `errorType`
const routeForbiddenResponse = ajv.compile({
	type: 'object',
	properties: {
		success: { type: 'boolean' },
		error: { type: 'string' },
	},
	required: ['success', 'error'],
	additionalProperties: false,
});

let thrown: unknown;

let app: ReturnType<typeof createNodeServer>;

describe('APIClass refusals', () => {
	const originalEnv = process.env.NODE_ENV;

	before(() => {
		mock.module('../lib/http/httpServer', { exports: { httpApp: createRootApp() } });
		mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts: { _accountData: {} as Record<string, unknown> } } });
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
		mock.module('../lib/2fa/code', {
			exports: {
				checkCodeForUser: () => {
					throw new Error('Unexpected two-factor check on a public route');
				},
			},
		});
		mock.module('../lib/metrics', { exports: { metrics: {} } });
		const { APIClass } = requireFreshApi<typeof import('./ApiClass')>(require, './ApiClass');
		const api = new APIClass({ apiPath: 'refusals/', useDefaultAuth: false, enableCors: false, prettyJson: false }).get(
			'throws',
			{
				authRequired: false,
				response: {
					200: successResponse,
					403: routeForbiddenResponse,
				},
			},
			async function action() {
				throw thrown;
			},
		);

		const rootApp = createRootApp();
		mountRouter(rootApp, api.router);
		app = createNodeServer(rootApp);
	});
	after(() => {
		mock.restoreAll();
		if (originalEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = originalEnv;
	});
	beforeEach(() => {
		process.env.NODE_ENV = 'test';
	});

	[
		'unauthorized',
		'error-unauthorized',
		'not-authorized',
		'not_authorized',
		'error-not-authorized',
		'error-not-allowed',
		'not-allowed',
		'no-permission',
		'error-not-authorized-federation',
		'forbidden',
		'error-forbidden',
	].forEach((code) => {
		it(`answers 403 to a thrown ${code}, even when the route declares its own 403 schema`, async () => {
			thrown = new Error(code);

			const response = await request(app).get('/refusals/throws');

			expect(response.statusCode).to.equal(403);
			expect(response.body).to.deep.equal({ success: false, error: code, errorType: 'error-forbidden' });
		});
	});

	it('answers a refusal thrown as a ClientSafeError with its reason, without the code suffix', async () => {
		thrown = new ClientSafeError('not_authorized', 'Unauthorized', { method: 'test' });

		const response = await request(app).get('/refusals/throws');

		expect(response.statusCode).to.equal(403);
		expect(response.body).to.deep.equal({ success: false, error: 'Unauthorized', errorType: 'error-forbidden' });
	});

	it('answers a refusal thrown as a ClientSafeError without a reason with the default message', async () => {
		thrown = new ClientSafeError('not_authorized');

		const response = await request(app).get('/refusals/throws');

		expect(response.statusCode).to.equal(403);
		expect(response.body).to.deep.equal({ success: false, error: 'You are not allowed to do this', errorType: 'error-forbidden' });
	});
});
