import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { AI_LICENSE_MODULE } from '@rocket.chat/ai-search';
import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { fn } from 'jest-mock';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const hashLoginToken = fn((token: string) => `hashed-${token}`);
const handleRpcMessage = fn<typeof import('./server').handleRpcMessage>();
type Handler = (context: unknown, next?: () => unknown) => Promise<Response>;
const mockRouter = {
	use: fn<(path: string, ...middleware: Handler[]) => void>(),
	post: fn<(path: string, handler: Handler) => void>(),
	get: fn<(path: string, handler: Handler) => void>(),
};

const API = {
	v1: {
		registerRateLimiterForRoute: fn(),
		enforceRateLimitForRoute: fn<(input: { response: Response; [key: string]: unknown }) => Promise<void>>(),
		router: {
			getHonoRouter: fn(() => mockRouter),
		},
	},
};
const authenticationMiddlewareForHono = fn((..._args: unknown[]) => fn());
const permissionsMiddleware = fn((..._args: unknown[]) => fn());

const settings = { get: fn<(key: string) => unknown>() };
const license = fn((..._args: unknown[]) => fn());

const usersModel = { findPersonalAccessTokenByHashedTokenAndUserId: fn<(...args: unknown[]) => Promise<unknown>>() };

const getMiddleware = (index: number) => {
	const middleware = mockRouter.use.mock.calls[0]?.[index];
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
				isJsonRpcRequest: fn(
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
			settings.get.mockReturnValue(true);
			handleRpcMessage.mockReset();
			API.v1.enforceRateLimitForRoute.mockReset().mockResolvedValue(undefined);
			usersModel.findPersonalAccessTokenByHashedTokenAndUserId.mockReset().mockResolvedValue({ _id: 'user-id' });
		});

		it('applies the API rate limiter to the authenticated user before handling MCP requests', async () => {
			const request = new Request('http://localhost/api/v1/mcp', {
				method: 'POST',
				headers: { authorization: 'Bearer access-token' },
			});
			const response = new Response();
			const next = fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(undefined);
			await rateLimitMiddleware()(
				{
					req: { method: 'POST', raw: request },
					res: response,
					get: (key: string) => (key === 'user' ? user : '192.0.2.1'),
				},
				next,
			);

			expect(API.v1.enforceRateLimitForRoute).toHaveBeenCalledWith({
				route: 'mcp',
				method: 'post',
				request,
				response,
				requestIp: '192.0.2.1',
				userId: 'user-id',
			});
			expect(next).toHaveBeenCalledTimes(1);
		});

		it('returns a JSON-RPC error with rate-limit headers when the limit is exceeded', async () => {
			API.v1.enforceRateLimitForRoute.mockImplementationOnce(async ({ response }: { response: Response }) => {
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
				fn(),
			);

			expect(result).toBeInstanceOf(Response);
			expect(result?.status).toBe(429);
			expect(result?.headers.get('X-RateLimit-Remaining')).toBe('0');
			await expect(result?.json()).resolves.toMatchObject({ error: { message: 'Please slow down' } });
		});

		it('registers the endpoint with authentication, permission, and license gates', () => {
			expect(API.v1.router.getHonoRouter).toHaveBeenCalledTimes(1);
			expect(authenticationMiddlewareForHono).toHaveBeenCalledWith(API.v1, expect.objectContaining({ authRequired: false }));
			expect(API.v1.registerRateLimiterForRoute).toHaveBeenCalledWith({
				route: 'mcp',
				rateLimiterOptions: { numRequestsAllowed: 60, intervalTimeInMS: 60_000 },
				methods: ['post'],
			});
			expect(permissionsMiddleware).toHaveBeenCalledWith(
				expect.objectContaining({
					permissionsRequired: { '*': { permissions: ['access-mcp'], operation: 'hasAll' } },
				}),
			);
			expect(license).toHaveBeenCalledWith(expect.objectContaining({ license: [AI_LICENSE_MODULE] }), expect.anything());
			expect(mockRouter.use).toHaveBeenCalledWith(
				'/mcp',
				expect.any(Function),
				expect.any(Function),
				expect.any(Function),
				expect.any(Function),
				expect.any(Function),
			);
			expect(mockRouter.post).toHaveBeenCalledWith('/mcp', expect.any(Function));
			expect(mockRouter.get).toHaveBeenCalledWith('/mcp', expect.any(Function));
		});

		it('adapts Hono POST requests to exact JSON-RPC responses', async () => {
			const response = { jsonrpc: '2.0' as const, id: 7, result: {} };
			handleRpcMessage.mockResolvedValue(response);
			const request = new Request('http://localhost/api/v1/mcp', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'x-auth-token': 'auth-token', 'x-user-id': 'user-id' },
				body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping' }),
			});
			const handler = mockRouter.post.mock.calls[0]?.[1];
			expect(handler).toBeDefined();
			if (!handler) {
				throw new Error('MCP POST handler was not registered');
			}

			const result = await handler({
				req: { raw: request },
				get: (key: string) => (key === 'user' ? user : '192.0.2.1'),
			});

			expect(result).toBeInstanceOf(Response);
			expect(result.status).toBe(200);
			await expect(result.json()).resolves.toEqual(response);
			expect(handleRpcMessage).toHaveBeenCalledWith(
				{ jsonrpc: '2.0', id: 7, method: 'ping' },
				{ userId: 'user-id', authToken: 'auth-token' },
				'192.0.2.1',
			);
		});

		it('dispatches tool calls with the OAuth access token the request was authenticated with', async () => {
			handleRpcMessage.mockResolvedValue({ jsonrpc: '2.0', id: 7, result: {} });
			const handler = mockRouter.post.mock.calls[0]?.[1];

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

			expect(handleRpcMessage).toHaveBeenCalledWith(expect.anything(), { userId: 'user-id', accessToken: 'access-token' }, '192.0.2.1');
		});

		it('returns a JSON-RPC parse error for malformed JSON', async () => {
			const handler = mockRouter.post.mock.calls[0]?.[1];
			expect(handler).toBeDefined();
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

			expect(result.status).toBe(400);
			await expect(result.json()).resolves.toMatchObject({ id: null, error: { code: -32700, message: 'Parse error' } });
			expect(handleRpcMessage).not.toHaveBeenCalled();
		});

		it('returns not found while MCP is disabled', async () => {
			settings.get.mockReturnValue(false);

			await expect(handleMcpPost(context)).resolves.toMatchObject({ statusCode: 404 });
			expect(handleMcpGet(context)).toMatchObject({ statusCode: 404 });
		});

		it('rejects empty and oversized JSON-RPC batches', async () => {
			await expect(handleMcpPost({ ...context, bodyParams: [] })).resolves.toMatchObject({
				statusCode: 400,
				body: { error: { code: -32600 } },
			});
			await expect(handleMcpPost({ ...context, bodyParams: Array.from({ length: 21 }, () => context.bodyParams) })).resolves.toMatchObject({
				statusCode: 400,
				body: { error: { code: -32600 } },
			});
			expect(handleRpcMessage).not.toHaveBeenCalled();
		});

		it('rejects JSON-RPC batches for protocol revisions that require one message per POST', async () => {
			await expect(
				handleMcpPost({
					...context,
					bodyParams: [context.bodyParams],
					request: new Request('http://localhost/api/v1/mcp', {
						headers: { 'mcp-protocol-version': '2025-11-25', 'x-auth-token': 'auth-token' },
					}),
				}),
			).resolves.toMatchObject({ statusCode: 400, body: { error: { code: -32600 } } });
			expect(handleRpcMessage).not.toHaveBeenCalled();
		});

		it('rejects a JSON-RPC response because this server does not issue client requests', async () => {
			const response = { jsonrpc: '2.0', id: 1, result: {} };

			await expect(handleMcpPost({ ...context, bodyParams: response })).resolves.toMatchObject({
				statusCode: 400,
				body: { error: { code: -32600 } },
			});
			expect(handleRpcMessage).not.toHaveBeenCalled();
		});

		it('processes valid and malformed entries independently in legacy JSON-RPC batches', async () => {
			const validResponse = { jsonrpc: '2.0' as const, id: 1, result: {} };
			const invalidResponse = { jsonrpc: '2.0' as const, id: null, error: { code: -32600, message: 'Invalid Request' } };
			const malformedEntry = { jsonrpc: '2.0', id: 2, result: {} };
			handleRpcMessage.mockResolvedValueOnce(validResponse).mockResolvedValueOnce(invalidResponse);

			await expect(handleMcpPost({ ...context, bodyParams: [context.bodyParams, malformedEntry] })).resolves.toEqual({
				statusCode: 200,
				body: [validResponse, invalidResponse],
			});
			expect(handleRpcMessage).toHaveBeenNthCalledWith(1, context.bodyParams, expect.anything(), context.requestIp, expect.anything());
			expect(handleRpcMessage).toHaveBeenNthCalledWith(2, malformedEntry, expect.anything(), context.requestIp, expect.anything());
		});

		it('acknowledges notifications without a response body', async () => {
			handleRpcMessage.mockResolvedValue(null);

			await expect(handleMcpPost(context)).resolves.toEqual({ statusCode: 202, body: undefined });
			await expect(handleMcpPost({ ...context, bodyParams: [context.bodyParams] })).resolves.toEqual({
				statusCode: 202,
				body: undefined,
			});
		});

		it('omits notification entries from batch responses', async () => {
			const response = { jsonrpc: '2.0' as const, id: 1, result: {} };
			handleRpcMessage.mockResolvedValueOnce(response).mockResolvedValueOnce(null);

			await expect(handleMcpPost({ ...context, bodyParams: [context.bodyParams, context.bodyParams] })).resolves.toEqual({
				statusCode: 200,
				body: [response],
			});
			const [firstCall, secondCall] = handleRpcMessage.mock.calls;
			expect(firstCall?.[3]).toBeDefined();
			expect(firstCall?.[3]).toBe(secondCall?.[3]);
		});

		it('limits concurrent calls while preserving batch response order', async () => {
			let inFlight = 0;
			let maxInFlight = 0;
			handleRpcMessage.mockImplementation(async (message) => {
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

			expect(maxInFlight).toBe(4);
			expect(response.body).toEqual(bodyParams.map(({ id }) => ({ jsonrpc: '2.0', id, result: {} })));
		});

		it('returns method not allowed for GET requests', () => {
			expect(handleMcpGet(context)).toMatchObject({ statusCode: 405, headers: { Allow: 'POST' } });
			expect(usersModel.findPersonalAccessTokenByHashedTokenAndUserId).not.toHaveBeenCalled();
		});

		it('rejects final encoded responses that exceed the MCP response limit', async () => {
			handleRpcMessage.mockResolvedValue({ jsonrpc: '2.0', id: 1, result: 'x'.repeat(5 * 1024 * 1024) });

			await expect(handleMcpPost(context)).resolves.toMatchObject({
				statusCode: 413,
				body: { error: { message: 'MCP response exceeds the 5 MiB limit' } },
			});
		});

		it('rejects browser requests from untrusted origins', async () => {
			settings.get.mockImplementation((setting) => {
				if (setting === 'MCP_Enabled') {
					return true;
				}
				if (setting === 'Site_Url') {
					return 'https://chat.example.com';
				}
				return false;
			});

			await expect(
				handleMcpPost({
					...context,
					request: new Request('https://chat.example.com/api/v1/mcp', {
						headers: { 'origin': 'https://attacker.example', 'x-auth-token': 'auth-token' },
					}),
				}),
			).resolves.toMatchObject({ statusCode: 403 });
			expect(handleRpcMessage).not.toHaveBeenCalled();
			expect(
				handleMcpGet({
					request: new Request('https://chat.example.com/api/v1/mcp', { headers: { origin: 'https://attacker.example' } }),
				}),
			).toMatchObject({ statusCode: 403 });
		});

		it('rejects unsupported protocol-version headers', async () => {
			await expect(
				handleMcpPost({
					...context,
					request: new Request('http://localhost/api/v1/mcp', {
						headers: { 'mcp-protocol-version': '2099-01-01', 'x-auth-token': 'auth-token' },
					}),
				}),
			).resolves.toMatchObject({ statusCode: 400 });
			expect(handleRpcMessage).not.toHaveBeenCalled();
		});
	});

	describe('MCP credentials', () => {
		const mcpRequest = (headers: Record<string, string>, url = 'http://localhost/api/v1/mcp') =>
			new Request(url, { method: 'POST', headers });

		beforeEach(() => {
			settings.get.mockReturnValue(true);
			usersModel.findPersonalAccessTokenByHashedTokenAndUserId.mockReset().mockResolvedValue({ _id: 'user-id' });
		});

		it('challenges a request without credentials, pointing at the protected resource metadata', async () => {
			await expect(checkMcpCredentials(mcpRequest({}), null)).resolves.toMatchObject({
				statusCode: 401,
				headers: { 'WWW-Authenticate': challenge },
				body: { jsonrpc: '2.0', id: null, error: { code: -32001 } },
			});
		});

		it('accepts a Personal Access Token', async () => {
			await expect(
				checkMcpCredentials(mcpRequest({ 'x-user-id': 'user-id', 'x-auth-token': 'auth-token' }), user),
			).resolves.toBeUndefined();
			expect(hashLoginToken).toHaveBeenCalledWith('auth-token');
			expect(usersModel.findPersonalAccessTokenByHashedTokenAndUserId).toHaveBeenCalledWith({
				userId: 'user-id',
				hashedToken: 'hashed-auth-token',
			});
		});

		it('refuses a login session token', async () => {
			usersModel.findPersonalAccessTokenByHashedTokenAndUserId.mockResolvedValue(null);

			await expect(
				checkMcpCredentials(mcpRequest({ 'x-user-id': 'user-id', 'x-auth-token': 'session-token' }), user),
			).resolves.toMatchObject({
				statusCode: 401,
				headers: { 'WWW-Authenticate': `${challenge}, error="invalid_token"` },
				body: { error: { message: 'Personal Access Token required' } },
			});
		});

		it('skips the token type lookup for GET, which runs no tools', async () => {
			const request = new Request('http://localhost/api/v1/mcp', { headers: { 'x-user-id': 'user-id', 'x-auth-token': 'session-token' } });

			await expect(checkMcpCredentials(request, user)).resolves.toBeUndefined();
			expect(usersModel.findPersonalAccessTokenByHashedTokenAndUserId).not.toHaveBeenCalled();
		});

		it('accepts an OAuth access token sent as a Bearer credential', async () => {
			await expect(checkMcpCredentials(mcpRequest({ authorization: 'Bearer access-token' }), user)).resolves.toBeUndefined();
			expect(usersModel.findPersonalAccessTokenByHashedTokenAndUserId).not.toHaveBeenCalled();
		});

		it('marks an access token the REST authentication did not accept as invalid', async () => {
			await expect(checkMcpCredentials(mcpRequest({ authorization: 'Bearer expired-token' }), null)).resolves.toMatchObject({
				statusCode: 401,
				headers: { 'WWW-Authenticate': `${challenge}, error="invalid_token"` },
			});
		});

		// The REST authentication also reads `access_token` from the query string, which MCP clients must not use.
		it('challenges a request whose only token is in the query string', async () => {
			await expect(
				checkMcpCredentials(mcpRequest({}, 'http://localhost/api/v1/mcp?access_token=access-token'), user),
			).resolves.toMatchObject({ statusCode: 401, headers: { 'WWW-Authenticate': challenge } });
		});

		it('lets authenticated requests through the route middleware', async () => {
			const next = fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(undefined);

			await mcpAuthenticationMiddleware()({ req: { raw: mcpRequest({ authorization: 'Bearer access-token' }) }, get: () => user }, next);

			expect(next).toHaveBeenCalledTimes(1);
		});

		it('answers an unauthenticated request with the challenge from the route middleware', async () => {
			const next = fn();

			const result = await mcpAuthenticationMiddleware()({ req: { raw: mcpRequest({}) }, get: () => null }, next);

			expect(result.status).toBe(401);
			expect(result.headers.get('WWW-Authenticate')).toBe(challenge);
			expect(next).not.toHaveBeenCalled();
		});

		it('does not advertise OAuth while MCP is disabled', async () => {
			settings.get.mockReturnValue(false);

			const result = await mcpAuthenticationMiddleware()({ req: { raw: mcpRequest({}) }, get: () => null }, fn());

			expect(result.status).toBe(404);
			expect(result.headers.get('WWW-Authenticate')).toBeNull();
		});
	});
});
