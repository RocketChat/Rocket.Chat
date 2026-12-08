import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { AI_LICENSE_MODULE } from '@rocket.chat/ai-search';
import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const hashLoginToken = sinon.stub<[string], string>().callsFake((token) => `hashed-${token}`);
type HandleRpcMessage = typeof import('./server').handleRpcMessage;
const handleRpcMessage = sinon.stub<Parameters<HandleRpcMessage>, ReturnType<HandleRpcMessage>>();
type Handler = (context: unknown, next?: () => unknown) => Promise<Response>;
const mockRouter = {
	use: sinon.stub<[path: string, ...middleware: Handler[]], void>(),
	post: sinon.stub<[path: string, handler: Handler], void>(),
	get: sinon.stub<[path: string, handler: Handler], void>(),
};

const API = {
	v1: {
		registerRateLimiterForRoute: sinon.stub(),
		enforceRateLimitForRoute: sinon.stub<[input: { response: Response; [key: string]: unknown }], Promise<void>>(),
		router: {
			getHonoRouter: sinon.stub().returns(mockRouter),
		},
	},
};
const authenticationMiddlewareForHono = sinon.stub().callsFake(() => sinon.stub());
const permissionsMiddleware = sinon.stub().callsFake(() => sinon.stub());

const settings = { get: sinon.stub<[key: string], unknown>() };
const license = sinon.stub().callsFake(() => sinon.stub());

const usersModel = { findPersonalAccessTokenByHashedTokenAndUserId: sinon.stub<[...args: unknown[]], Promise<unknown>>() };

const getMiddleware = (index: number) => {
	const middleware = mockRouter.use.args[0]?.[index];
	if (typeof middleware !== 'function') {
		throw new Error(`MCP middleware ${index} was not registered`);
	}
	return middleware;
};

const mcpAuthenticationMiddleware = () => getMiddleware(2);
const rateLimitMiddleware = () => getMiddleware(3);

const context = {
	bodyParams: { jsonrpc: '2.0', id: 1, method: 'ping' },
	auth: { userId: 'user-id', authToken: 'auth-token' },
	requestIp: '192.0.2.1',
	request: new Request('http://localhost/api/v1/mcp', { headers: { 'x-auth-token': 'auth-token' } }),
};

const user = { _id: 'user-id', username: 'user' } as IUser;

const challenge = 'Bearer resource_metadata="https://chat.example.com/.well-known/oauth-protected-resource/api/v1/mcp"';

describe('MCP endpoint', () => {
	let checkMcpCredentials: (typeof import('./index'))['checkMcpCredentials'];
	let handleMcpGet: (typeof import('./index'))['handleMcpGet'];
	let handleMcpPost: (typeof import('./index'))['handleMcpPost'];

	before(() => {
		mock.module('@rocket.chat/account-utils', { exports: { hashLoginToken } });
		mockModel('Users', usersModel);
		mock.module('./metadata', {
			exports: {
				getProtectedResourceMetadataUrl: () => 'https://chat.example.com/.well-known/oauth-protected-resource/api/v1/mcp',
			},
		});
		mock.module('./server', {
			exports: {
				handleRpcMessage,
				isJsonRpcRequest: sinon
					.stub()
					.callsFake(
						(value: unknown) =>
							typeof value === 'object' && value !== null && 'jsonrpc' in value && value.jsonrpc === '2.0' && 'method' in value,
					),
			},
		});
		mock.module('../../../../server/api', { exports: { API } });
		mock.module('../../../../server/api/v1/middlewares/authenticationHono', { exports: { authenticationMiddlewareForHono } });
		mock.module('../../../../server/api/v1/middlewares/permissions', { exports: { permissionsMiddleware } });
		mock.module('../v1/middlewares/license', { exports: { license } });
		mock.module('../../../../server/settings/cached', { exports: { settings } });
		({ checkMcpCredentials, handleMcpGet, handleMcpPost } = requireFresh<typeof import('./index')>(require, './index', './transport'));
	});

	after(() => {
		mock.restoreAll();
	});

	describe('MCP HTTP route', () => {
		beforeEach(() => {
			settings.get.returns(true);
			handleRpcMessage.reset();
			API.v1.enforceRateLimitForRoute.reset();
			API.v1.enforceRateLimitForRoute.resolves(undefined);
			usersModel.findPersonalAccessTokenByHashedTokenAndUserId.reset();
			usersModel.findPersonalAccessTokenByHashedTokenAndUserId.resolves({ _id: 'user-id' });
		});

		it('applies the API rate limiter to the authenticated user before handling MCP requests', async () => {
			const request = new Request('http://localhost/api/v1/mcp', {
				method: 'POST',
				headers: { authorization: 'Bearer access-token' },
			});
			const response = new Response();
			const next = sinon.stub<[...args: unknown[]], Promise<unknown>>().resolves(undefined);
			await rateLimitMiddleware()(
				{
					req: { method: 'POST', raw: request },
					res: response,
					get: (key: string) => (key === 'user' ? user : '192.0.2.1'),
				},
				next,
			);

			sinon.assert.calledWithExactly(API.v1.enforceRateLimitForRoute, {
				route: 'mcp',
				method: 'post',
				request,
				response,
				requestIp: '192.0.2.1',
				userId: 'user-id',
			});
			expect(next.callCount).to.equal(1);
		});

		it('returns a JSON-RPC error with rate-limit headers when the limit is exceeded', async () => {
			API.v1.enforceRateLimitForRoute.onFirstCall().callsFake(async ({ response }: { response: Response }) => {
				response.headers.set('X-RateLimit-Remaining', '0');
				throw Object.assign(new Error('Please slow down'), { error: 'error-too-many-requests', reason: 'Please slow down' });
			});
			const request = new Request('http://localhost/api/v1/mcp', { method: 'POST', headers: { 'x-user-id': 'user-id' } });
			const result = await rateLimitMiddleware()(
				{
					req: { method: 'POST', raw: request },
					res: new Response(),
					get: (key: string) => (key === 'user' ? user : '192.0.2.1'),
				},
				sinon.stub(),
			);

			expect(result).to.be.instanceOf(Response);
			expect(result?.status).to.equal(429);
			expect(result?.headers.get('X-RateLimit-Remaining')).to.equal('0');
			sinon.assert.match(await result?.json(), { error: { message: 'Please slow down' } });
		});

		it('registers the endpoint with authentication, permission, and license gates', () => {
			expect(API.v1.router.getHonoRouter.callCount).to.equal(1);
			sinon.assert.calledWithExactly(authenticationMiddlewareForHono, API.v1, sinon.match({ authRequired: false }));
			sinon.assert.calledWithExactly(API.v1.registerRateLimiterForRoute, {
				route: 'mcp',
				rateLimiterOptions: { numRequestsAllowed: 60, intervalTimeInMS: 60_000 },
				methods: ['post'],
			});
			sinon.assert.calledWithExactly(
				permissionsMiddleware,
				sinon.match({
					permissionsRequired: { '*': { permissions: ['access-mcp'], operation: 'hasAll' } },
				}),
			);
			sinon.assert.calledWithExactly(license, sinon.match({ license: [AI_LICENSE_MODULE] }), sinon.match.defined);
			sinon.assert.calledWithExactly(
				mockRouter.use,
				'/mcp',
				sinon.match.func,
				sinon.match.func,
				sinon.match.func,
				sinon.match.func,
				sinon.match.func,
			);
			sinon.assert.calledWithExactly(mockRouter.post, '/mcp', sinon.match.func);
			sinon.assert.calledWithExactly(mockRouter.get, '/mcp', sinon.match.func);
		});

		it('adapts Hono POST requests to exact JSON-RPC responses', async () => {
			const response = { jsonrpc: '2.0' as const, id: 7, result: {} };
			handleRpcMessage.resolves(response);
			const request = new Request('http://localhost/api/v1/mcp', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'x-auth-token': 'auth-token', 'x-user-id': 'user-id' },
				body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping' }),
			});
			const handler = mockRouter.post.args[0]?.[1];
			expect(handler).to.not.be.undefined;
			if (!handler) {
				throw new Error('MCP POST handler was not registered');
			}

			const result = await handler({
				req: { raw: request },
				get: (key: string) => (key === 'user' ? user : '192.0.2.1'),
			});

			expect(result).to.be.instanceOf(Response);
			expect(result.status).to.equal(200);
			await expect(result.json()).to.eventually.deep.equal(response);
			sinon.assert.calledWithExactly(
				handleRpcMessage,
				{ jsonrpc: '2.0', id: 7, method: 'ping' },
				{ userId: 'user-id', authToken: 'auth-token' },
				'192.0.2.1',
			);
		});

		it('dispatches tool calls with the OAuth access token the request was authenticated with', async () => {
			handleRpcMessage.resolves({ jsonrpc: '2.0', id: 7, result: {} });
			const handler = mockRouter.post.args[0]?.[1];

			await handler({
				req: {
					raw: new Request('http://localhost/api/v1/mcp', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json', 'authorization': 'Bearer access-token' },
						body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping' }),
					}),
				},
				get: (key: string) => (key === 'user' ? user : '192.0.2.1'),
			});

			sinon.assert.calledWithExactly(
				handleRpcMessage,
				sinon.match.defined,
				{ userId: 'user-id', accessToken: 'access-token' },
				'192.0.2.1',
			);
		});

		it('returns a JSON-RPC parse error for malformed JSON', async () => {
			const handler = mockRouter.post.args[0]?.[1];
			expect(handler).to.not.be.undefined;
			if (!handler) {
				throw new Error('MCP POST handler was not registered');
			}

			const result = await handler({
				req: {
					raw: new Request('http://localhost/api/v1/mcp', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json', 'x-auth-token': 'auth-token', 'x-user-id': 'user-id' },
						body: '{',
					}),
				},
				get: (key: string) => (key === 'user' ? user : '192.0.2.1'),
			});

			expect(result.status).to.equal(400);
			sinon.assert.match(await result.json(), { id: null, error: { code: -32700, message: 'Parse error' } });
			expect(handleRpcMessage.called).to.be.false;
		});

		it('returns not found while MCP is disabled', async () => {
			settings.get.returns(false);

			sinon.assert.match(await handleMcpPost(context), { statusCode: 404 });
			sinon.assert.match(handleMcpGet(context), { statusCode: 404 });
		});

		it('rejects empty and oversized JSON-RPC batches', async () => {
			sinon.assert.match(await handleMcpPost({ ...context, bodyParams: [] }), {
				statusCode: 400,
				body: { error: { code: -32600 } },
			});
			sinon.assert.match(await handleMcpPost({ ...context, bodyParams: Array.from({ length: 21 }, () => context.bodyParams) }), {
				statusCode: 400,
				body: { error: { code: -32600 } },
			});
			expect(handleRpcMessage.called).to.be.false;
		});

		it('rejects JSON-RPC batches for protocol revisions that require one message per POST', async () => {
			sinon.assert.match(
				await handleMcpPost({
					...context,
					bodyParams: [context.bodyParams],
					request: new Request('http://localhost/api/v1/mcp', {
						headers: { 'mcp-protocol-version': '2025-11-25', 'x-auth-token': 'auth-token' },
					}),
				}),
				{ statusCode: 400, body: { error: { code: -32600 } } },
			);
			expect(handleRpcMessage.called).to.be.false;
		});

		it('rejects a JSON-RPC response because this server does not issue client requests', async () => {
			const response = { jsonrpc: '2.0', id: 1, result: {} };

			sinon.assert.match(await handleMcpPost({ ...context, bodyParams: response }), {
				statusCode: 400,
				body: { error: { code: -32600 } },
			});
			expect(handleRpcMessage.called).to.be.false;
		});

		it('processes valid and malformed entries independently in legacy JSON-RPC batches', async () => {
			const validResponse = { jsonrpc: '2.0' as const, id: 1, result: {} };
			const invalidResponse = { jsonrpc: '2.0' as const, id: null, error: { code: -32600, message: 'Invalid Request' } };
			const malformedEntry = { jsonrpc: '2.0', id: 2, result: {} };
			handleRpcMessage.onFirstCall().resolves(validResponse).onSecondCall().resolves(invalidResponse);

			await expect(handleMcpPost({ ...context, bodyParams: [context.bodyParams, malformedEntry] })).to.eventually.deep.equal({
				statusCode: 200,
				body: [validResponse, invalidResponse],
			});
			sinon.assert.calledWithExactly(
				handleRpcMessage.getCall(0),
				context.bodyParams,
				sinon.match.defined,
				context.requestIp,
				sinon.match.defined,
			);
			sinon.assert.calledWithExactly(
				handleRpcMessage.getCall(1),
				malformedEntry,
				sinon.match.defined,
				context.requestIp,
				sinon.match.defined,
			);
		});

		it('acknowledges notifications without a response body', async () => {
			handleRpcMessage.resolves(null);

			await expect(handleMcpPost(context)).to.eventually.deep.equal({ statusCode: 202, body: undefined });
			await expect(handleMcpPost({ ...context, bodyParams: [context.bodyParams] })).to.eventually.deep.equal({
				statusCode: 202,
				body: undefined,
			});
		});

		it('omits notification entries from batch responses', async () => {
			const response = { jsonrpc: '2.0' as const, id: 1, result: {} };
			handleRpcMessage.onFirstCall().resolves(response).onSecondCall().resolves(null);

			await expect(handleMcpPost({ ...context, bodyParams: [context.bodyParams, context.bodyParams] })).to.eventually.deep.equal({
				statusCode: 200,
				body: [response],
			});
			const [firstCall, secondCall] = handleRpcMessage.args;
			expect(firstCall?.[3]).to.not.be.undefined;
			expect(firstCall?.[3]).to.equal(secondCall?.[3]);
		});

		it('limits concurrent calls while preserving batch response order', async () => {
			let inFlight = 0;
			let maxInFlight = 0;
			handleRpcMessage.callsFake(async (message) => {
				inFlight += 1;
				maxInFlight = Math.max(maxInFlight, inFlight);
				await Promise.resolve();
				inFlight -= 1;
				if (typeof message !== 'object' || message === null || !('id' in message) || typeof message.id !== 'number') {
					throw new Error('Expected a numbered JSON-RPC request');
				}
				return { jsonrpc: '2.0', id: message.id, result: {} };
			});
			const bodyParams = Array.from({ length: 20 }, (_, id) => ({ jsonrpc: '2.0', id, method: 'ping' }));

			const response = await handleMcpPost({ ...context, bodyParams });

			expect(maxInFlight).to.equal(4);
			expect(response.body).to.deep.equal(bodyParams.map(({ id }) => ({ jsonrpc: '2.0', id, result: {} })));
		});

		it('returns method not allowed for GET requests', () => {
			sinon.assert.match(handleMcpGet(context), { statusCode: 405, headers: { Allow: 'POST' } });
			expect(usersModel.findPersonalAccessTokenByHashedTokenAndUserId.called).to.be.false;
		});

		it('rejects final encoded responses that exceed the MCP response limit', async () => {
			handleRpcMessage.resolves({ jsonrpc: '2.0', id: 1, result: 'x'.repeat(5 * 1024 * 1024) });

			sinon.assert.match(await handleMcpPost(context), {
				statusCode: 413,
				body: { error: { message: 'MCP response exceeds the 5 MiB limit' } },
			});
		});

		it('rejects browser requests from untrusted origins', async () => {
			settings.get.callsFake((setting) => {
				if (setting === 'MCP_Enabled') {
					return true;
				}
				if (setting === 'Site_Url') {
					return 'https://chat.example.com';
				}
				return false;
			});

			sinon.assert.match(
				await handleMcpPost({
					...context,
					request: new Request('https://chat.example.com/api/v1/mcp', {
						headers: { 'origin': 'https://attacker.example', 'x-auth-token': 'auth-token' },
					}),
				}),
				{ statusCode: 403 },
			);
			expect(handleRpcMessage.called).to.be.false;
			sinon.assert.match(
				handleMcpGet({
					request: new Request('https://chat.example.com/api/v1/mcp', { headers: { origin: 'https://attacker.example' } }),
				}),
				{ statusCode: 403 },
			);
		});

		it('rejects unsupported protocol-version headers', async () => {
			sinon.assert.match(
				await handleMcpPost({
					...context,
					request: new Request('http://localhost/api/v1/mcp', {
						headers: { 'mcp-protocol-version': '2099-01-01', 'x-auth-token': 'auth-token' },
					}),
				}),
				{ statusCode: 400 },
			);
			expect(handleRpcMessage.called).to.be.false;
		});
	});

	describe('MCP credentials', () => {
		const mcpRequest = (headers: Record<string, string>, url = 'http://localhost/api/v1/mcp') =>
			new Request(url, { method: 'POST', headers });

		beforeEach(() => {
			settings.get.returns(true);
			usersModel.findPersonalAccessTokenByHashedTokenAndUserId.reset();
			usersModel.findPersonalAccessTokenByHashedTokenAndUserId.resolves({ _id: 'user-id' });
		});

		it('challenges a request without credentials, pointing at the protected resource metadata', async () => {
			sinon.assert.match(await checkMcpCredentials(mcpRequest({}), null), {
				statusCode: 401,
				headers: { 'WWW-Authenticate': challenge },
				body: { jsonrpc: '2.0', id: null, error: { code: -32001 } },
			});
		});

		it('accepts a Personal Access Token', async () => {
			await expect(checkMcpCredentials(mcpRequest({ 'x-user-id': 'user-id', 'x-auth-token': 'auth-token' }), user)).to.eventually.be
				.undefined;
			sinon.assert.calledWithExactly(hashLoginToken, 'auth-token');
			sinon.assert.calledWithExactly(usersModel.findPersonalAccessTokenByHashedTokenAndUserId, {
				userId: 'user-id',
				hashedToken: 'hashed-auth-token',
			});
		});

		it('refuses a login session token', async () => {
			usersModel.findPersonalAccessTokenByHashedTokenAndUserId.resolves(null);

			sinon.assert.match(await checkMcpCredentials(mcpRequest({ 'x-user-id': 'user-id', 'x-auth-token': 'session-token' }), user), {
				statusCode: 401,
				headers: { 'WWW-Authenticate': `${challenge}, error="invalid_token"` },
				body: { error: { message: 'Personal Access Token required' } },
			});
		});

		it('skips the token type lookup for GET, which runs no tools', async () => {
			const request = new Request('http://localhost/api/v1/mcp', { headers: { 'x-user-id': 'user-id', 'x-auth-token': 'session-token' } });

			await expect(checkMcpCredentials(request, user)).to.eventually.be.undefined;
			expect(usersModel.findPersonalAccessTokenByHashedTokenAndUserId.called).to.be.false;
		});

		it('accepts an OAuth access token sent as a Bearer credential', async () => {
			await expect(checkMcpCredentials(mcpRequest({ authorization: 'Bearer access-token' }), user)).to.eventually.be.undefined;
			expect(usersModel.findPersonalAccessTokenByHashedTokenAndUserId.called).to.be.false;
		});

		it('marks an access token the REST authentication did not accept as invalid', async () => {
			sinon.assert.match(await checkMcpCredentials(mcpRequest({ authorization: 'Bearer expired-token' }), null), {
				statusCode: 401,
				headers: { 'WWW-Authenticate': `${challenge}, error="invalid_token"` },
			});
		});

		// The REST authentication also reads `access_token` from the query string, which MCP clients must not use.
		it('challenges a request whose only token is in the query string', async () => {
			sinon.assert.match(await checkMcpCredentials(mcpRequest({}, 'http://localhost/api/v1/mcp?access_token=access-token'), user), {
				statusCode: 401,
				headers: { 'WWW-Authenticate': challenge },
			});
		});

		it('lets authenticated requests through the route middleware', async () => {
			const next = sinon.stub<[...args: unknown[]], Promise<unknown>>().resolves(undefined);

			await mcpAuthenticationMiddleware()({ req: { raw: mcpRequest({ authorization: 'Bearer access-token' }) }, get: () => user }, next);

			expect(next.callCount).to.equal(1);
		});

		it('answers an unauthenticated request with the challenge from the route middleware', async () => {
			const next = sinon.stub();

			const result = await mcpAuthenticationMiddleware()({ req: { raw: mcpRequest({}) }, get: () => null }, next);

			expect(result.status).to.equal(401);
			expect(result.headers.get('WWW-Authenticate')).to.equal(challenge);
			expect(next.called).to.be.false;
		});

		it('does not advertise OAuth while MCP is disabled', async () => {
			settings.get.returns(false);

			const result = await mcpAuthenticationMiddleware()({ req: { raw: mcpRequest({}) }, get: () => null }, sinon.stub());

			expect(result.status).to.equal(404);
			expect(result.headers.get('WWW-Authenticate')).to.be.null;
		});
	});
});
