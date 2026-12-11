import { describe, it } from 'node:test';

import { Router, createNodeServer, createRootApp, mountRouter } from '@rocket.chat/http-router';
import Ajv from 'ajv';
import { expect } from 'chai';
import request from 'supertest';

import { cors } from './cors';
import { CachedSettings } from '../../../settings/CachedSettings';

const serve = (router: Parameters<typeof mountRouter>[1]) => {
	const app = createRootApp();
	mountRouter(app, router);
	return createNodeServer(app);
};

describe('Cors middleware', () => {
	it('should return allow-origin header for GET if CORS enabled', async () => {
		const ajv = new Ajv();
		const api = new Router('/api');
		const settings = new CachedSettings();

		settings.set({
			_id: 'API_Enable_CORS',
			value: true,
		} as any);
		settings.set({
			_id: 'API_CORS_Origin',
			value: '*',
		} as any);

		api.use(cors(settings)).get(
			'/test',
			{
				response: {
					200: ajv.compile({
						type: 'object',
						properties: {
							message: { type: 'string' },
						},
					}),
				},
			},
			async () => {
				return {
					statusCode: 200,
					body: {
						message: 'CORS test successful',
					},
				};
			},
		);

		const app = serve(api);

		const response = await request(app).get('/api/test').set('origin', 'http://localhost');

		expect(response.statusCode).to.equal(200);
		expect(response.body).to.have.property('message', 'CORS test successful');
		expect(response.headers).to.have.property('access-control-allow-origin', '*');
		expect(response.headers).to.not.have.property('access-control-allow-methods');
		expect(response.headers).to.have.property('access-control-allow-headers');
	});

	it('should return allow-origin header for GET if CORS disabled', async () => {
		const ajv = new Ajv();
		const api = new Router('/api');
		const settings = new CachedSettings();

		settings.set({
			_id: 'API_Enable_CORS',
			value: false,
		} as any);

		api.use(cors(settings)).get(
			'/test',
			{
				response: {
					200: ajv.compile({
						type: 'object',
						properties: {
							message: { type: 'string' },
						},
					}),
				},
			},
			async () => {
				return {
					statusCode: 200,
					body: {
						message: 'CORS test successful',
					},
				};
			},
		);

		const app = serve(api);

		const response = await request(app).get('/api/test').set('origin', 'http://localhost');

		expect(response.statusCode).to.equal(200);
		expect(response.body).to.have.property('message', 'CORS test successful');
		expect(response.headers).to.have.property('access-control-allow-origin', '*');
		expect(response.headers).to.not.have.property('access-control-allow-methods');
		expect(response.headers).to.have.property('access-control-allow-headers');
	});

	it('should handle CORS if enabled to *', async () => {
		const ajv = new Ajv();
		const api = new Router('/api');
		const settings = new CachedSettings();

		settings.set({
			_id: 'API_Enable_CORS',
			value: true,
		} as any);
		settings.set({
			_id: 'API_CORS_Origin',
			value: '*',
		} as any);
		settings.set({
			_id: 'MCP_Enabled',
			value: true,
		} as any);

		api.use(cors(settings)).get(
			'/test',
			{
				response: {
					200: ajv.compile({
						type: 'object',
						properties: {
							message: { type: 'string' },
						},
					}),
				},
			},
			async () => {
				return {
					statusCode: 200,
					body: {
						message: 'CORS test successful',
					},
				};
			},
		);

		const app = serve(api);

		const response = await request(app)
			.options('/api/test')
			.set('origin', 'http://localhost')
			.set('access-control-request-method', 'POST')
			.set('access-control-request-headers', 'Content-Type, MCP-Protocol-Version');

		expect(response.statusCode).to.equal(200);
		expect(response.body).to.not.have.property('message', 'CORS test successful');
		expect(response.headers).to.have.property('access-control-allow-origin', '*');
		expect(response.headers).to.have.property('access-control-allow-methods', 'GET, POST, PUT, DELETE, HEAD, PATCH');
		expect(response.headers).to.have.property(
			'access-control-allow-headers',
			'Origin, X-Requested-With, Content-Type, Accept, X-User-Id, X-Auth-Token, x-visitor-token, Authorization, MCP-Protocol-Version',
		);
	});

	it('should handle CORS if enabled to specific origin', async () => {
		const ajv = new Ajv();
		const api = new Router('/api');
		const settings = new CachedSettings();

		settings.set({
			_id: 'API_Enable_CORS',
			value: true,
		} as any);
		settings.set({
			_id: 'API_CORS_Origin',
			value: 'http://localhost',
		} as any);
		settings.set({
			_id: 'MCP_Enabled',
			value: true,
		} as any);

		api.use(cors(settings)).get(
			'/test',
			{
				response: {
					200: ajv.compile({
						type: 'object',
						properties: {
							message: { type: 'string' },
						},
					}),
				},
			},
			async () => {
				return {
					statusCode: 200,
					body: {
						message: 'CORS test successful',
					},
				};
			},
		);

		const app = serve(api);

		const response = await request(app)
			.options('/api/test')
			.set('origin', 'http://localhost')
			.set('access-control-request-method', 'POST')
			.set('access-control-request-headers', 'Content-Type, MCP-Protocol-Version');

		expect(response.statusCode).to.equal(200);
		expect(response.body).to.not.have.property('message', 'CORS test successful');
		expect(response.headers).to.have.property('access-control-allow-origin', 'http://localhost');
		expect(response.headers).to.have.property('access-control-allow-methods', 'GET, POST, PUT, DELETE, HEAD, PATCH');
		expect(response.headers).to.have.property(
			'access-control-allow-headers',
			'Origin, X-Requested-With, Content-Type, Accept, X-User-Id, X-Auth-Token, x-visitor-token, Authorization, MCP-Protocol-Version',
		);
	});

	it('should not advertise the MCP protocol header while MCP is disabled', async () => {
		const ajv = new Ajv();
		const api = new Router('/api');
		const settings = new CachedSettings();

		settings.set({ _id: 'API_Enable_CORS', value: true } as any);
		settings.set({ _id: 'API_CORS_Origin', value: '*' } as any);
		settings.set({ _id: 'MCP_Enabled', value: false } as any);

		api
			.use(cors(settings))
			.get('/test', { response: { 200: ajv.compile({ type: 'object' }) } }, async () => ({ statusCode: 200, body: {} }));
		const app = serve(api);

		const response = await request(app).options('/api/test').set('origin', 'http://localhost').set('access-control-request-method', 'POST');

		expect(response.statusCode).to.equal(200);
		expect(response.headers['access-control-allow-headers']).to.not.include('MCP-Protocol-Version');
	});

	it('should not handle CORS if origin is not allowed', async () => {
		const ajv = new Ajv();
		const api = new Router('/api');
		const settings = new CachedSettings();

		settings.set({
			_id: 'API_Enable_CORS',
			value: true,
		} as any);
		settings.set({
			_id: 'API_CORS_Origin',
			value: 'http://localhost',
		} as any);

		api.use(cors(settings)).get(
			'/test',
			{
				response: {
					200: ajv.compile({
						type: 'object',
						properties: {
							message: { type: 'string' },
						},
					}),
				},
			},
			async () => {
				return {
					statusCode: 200,
					body: {
						message: 'CORS test successful',
					},
				};
			},
		);

		const app = serve(api);

		const response = await request(app).options('/api/test').set('origin', 'http://example.com');

		expect(response.statusCode).to.equal(403);
	});

	it('should not handle CORS if disabled', async () => {
		const ajv = new Ajv();
		const api = new Router('/api');
		const settings = new CachedSettings();

		settings.set({
			_id: 'API_Enable_CORS',
			value: false,
		} as any);

		api.use(cors(settings)).get(
			'/test',
			{
				response: {
					200: ajv.compile({
						type: 'object',
						properties: {
							message: { type: 'string' },
						},
					}),
				},
			},
			async () => {
				return {
					statusCode: 200,
					body: {
						message: 'CORS test successful',
					},
				};
			},
		);

		const app = serve(api);

		const response = await request(app).options('/api/test').set('origin', 'http://localhost');

		expect(response.statusCode).to.equal(405);
		expect(response.text).to.equal('CORS not enabled. Go to "Admin > General > REST Api" to enable it.');
		expect(response.headers).to.not.have.property('access-control-allow-origin');
	});
});
