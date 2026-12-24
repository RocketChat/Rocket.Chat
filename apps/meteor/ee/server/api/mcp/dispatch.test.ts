import { afterEach, describe, it } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { createMcpResponseBudget, dispatchTool } from './dispatch';
import type { McpAuth } from './server';

const sandbox = sinon.createSandbox();

const auth: McpAuth = {
	userId: 'user-id',
	authToken: 'auth-token',
};

describe('MCP tool dispatch', () => {
	const originalPort = process.env.PORT;
	const runtimeGlobal = globalThis as typeof globalThis & { __meteor_runtime_config__?: { ROOT_URL_PATH_PREFIX?: string } };
	const originalRuntimeConfig = runtimeGlobal.__meteor_runtime_config__;

	afterEach(() => {
		sandbox.restore();
		if (originalPort === undefined) {
			delete process.env.PORT;
		} else {
			process.env.PORT = originalPort;
		}
		if (originalRuntimeConfig === undefined) {
			delete runtimeGlobal.__meteor_runtime_config__;
		} else {
			runtimeGlobal.__meteor_runtime_config__ = originalRuntimeConfig;
		}
	});

	it('forwards GET arguments and caller identity to the local REST API', async () => {
		process.env.PORT = '3100';
		runtimeGlobal.__meteor_runtime_config__ = { ROOT_URL_PATH_PREFIX: '/chat' };
		const fetchMock = sandbox
			.stub(global, 'fetch')
			.resolves(new Response(JSON.stringify({ message: { _id: 'message-id' } }), { status: 200 }));

		const result = await dispatchTool(
			{
				name: 'chat_getMessage',
				description: 'Get a message',
				inputSchema: { type: 'object' },
				path: '/api/v1/chat.getMessage',
				method: 'get',
			},
			{ msgId: 'message-id', fields: { msg: 1 }, optional: undefined },
			auth,
			'192.0.2.1',
		);

		const [url, init] = fetchMock.firstCall.args;
		expect(url).to.equal('http://127.0.0.1:3100/chat/api/v1/chat.getMessage?msgId=message-id&fields=%7B%22msg%22%3A1%7D');
		expect(init).to.deep.include({
			method: 'GET',
			redirect: 'error',
			headers: {
				'Content-Type': 'application/json',
				'X-User-Id': 'user-id',
				'X-Auth-Token': 'auth-token',
				'X-Real-IP': '192.0.2.1',
			},
		});
		expect(init?.signal).to.be.instanceOf(AbortSignal);
		expect(result).to.deep.equal({ ok: true, status: 200, body: { message: { _id: 'message-id' } } });
	});

	it('serializes GET array arguments as repeated query parameters', async () => {
		process.env.PORT = '3100';
		const fetchMock = sandbox.stub(global, 'fetch').resolves(new Response(JSON.stringify({ members: [], total: 0 }), { status: 200 }));

		await dispatchTool(
			{
				name: 'get_rooms_membersOrderedByRole',
				description: 'Get room members ordered by role',
				inputSchema: { type: 'object' },
				path: '/api/v1/rooms.membersOrderedByRole',
				method: 'get',
			},
			{
				roomId: 'GENERAL',
				status: ['online', undefined, 'away'],
				empty: [],
				fields: { username: 1 },
			},
			auth,
		);

		const [url] = fetchMock.firstCall.args;
		expect(url).to.equal(
			'http://127.0.0.1:3100/api/v1/rooms.membersOrderedByRole?roomId=GENERAL&status=online&status=away&fields=%7B%22username%22%3A1%7D',
		);
	});

	it('gives the intelligent search answer more time than other tools', async () => {
		sandbox.stub(global, 'fetch').callsFake(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
		const timeoutSpy = sandbox.spy(AbortSignal, 'timeout');
		const tool = (path: string) => ({ name: 'tool', description: 'Tool', inputSchema: { type: 'object' }, path, method: 'post' as const });

		await dispatchTool(tool('/api/v1/ai.search.answer'), { query: 'q', messages: ['message-id'] }, auth);
		await dispatchTool(tool('/api/v1/chat.postMessage'), { roomId: 'room-id', text: 'Hello' }, auth);

		expect(timeoutSpy.firstCall.args[0]).to.equal(30_000);
		expect(timeoutSpy.secondCall.args[0]).to.equal(20_000);
	});

	it('forwards an OAuth access token as a Bearer credential', async () => {
		const fetchMock = sandbox.stub(global, 'fetch').resolves(new Response(JSON.stringify({ success: true }), { status: 200 }));

		await dispatchTool(
			{
				name: 'chat_postMessage',
				description: 'Post a message',
				inputSchema: { type: 'object' },
				path: '/api/v1/chat.postMessage',
				method: 'post',
			},
			{ roomId: 'room-id', text: 'Hello' },
			{ userId: 'user-id', accessToken: 'access-token' },
			'192.0.2.1',
		);

		const [url, init] = fetchMock.firstCall.args;
		expect(url).to.be.a('string');
		expect(init).to.deep.include({
			headers: {
				'Content-Type': 'application/json',
				'Authorization': 'Bearer access-token',
				'X-Real-IP': '192.0.2.1',
			},
		});
	});

	it('preserves non-JSON error responses', async () => {
		sandbox.stub(global, 'fetch').resolves(new Response('Service unavailable', { status: 503 }));

		await expect(
			dispatchTool(
				{
					name: 'chat_postMessage',
					description: 'Post a message',
					inputSchema: { type: 'object' },
					path: '/api/v1/chat.postMessage',
					method: 'post',
				},
				{ roomId: 'room-id', text: 'Hello' },
				auth,
			),
		).to.eventually.deep.equal({ ok: false, status: 503, body: 'Service unavailable' });
	});

	it('handles empty REST responses', async () => {
		sandbox.stub(global, 'fetch').resolves(new Response(null, { status: 204 }));

		await expect(
			dispatchTool(
				{
					name: 'subscriptions_read',
					description: 'Mark a subscription as read',
					inputSchema: { type: 'object' },
					path: '/api/v1/subscriptions.read',
					method: 'post',
				},
				{ rid: 'room-id' },
				auth,
			),
		).to.eventually.deep.equal({ ok: true, status: 204, body: '' });
	});

	it('rejects responses whose content length exceeds the MCP result size limit', async () => {
		sandbox.stub(global, 'fetch').resolves(
			new Response(null, {
				status: 200,
				headers: { 'content-length': String(5 * 1024 * 1024 + 1) },
			}),
		);

		await expect(
			dispatchTool(
				{
					name: 'rooms_get',
					description: 'Get rooms',
					inputSchema: { type: 'object' },
					path: '/api/v1/rooms.get',
					method: 'get',
				},
				{},
				auth,
			),
		).to.be.rejectedWith('MCP tool response exceeds the 5 MiB limit');
	});

	it('stops streaming responses that exceed the MCP result size limit', async () => {
		sandbox.stub(global, 'fetch').resolves(new Response(new Uint8Array(5 * 1024 * 1024 + 1), { status: 200 }));

		await expect(
			dispatchTool(
				{
					name: 'rooms_get',
					description: 'Get rooms',
					inputSchema: { type: 'object' },
					path: '/api/v1/rooms.get',
					method: 'get',
				},
				{},
				auth,
			),
		).to.be.rejectedWith('MCP tool response exceeds the 5 MiB limit');
	});

	it('shares the response size budget across batched tool calls', async () => {
		sandbox.stub(global, 'fetch').callsFake(async () => new Response('abc', { status: 200 }));
		const responseBudget = createMcpResponseBudget(5);
		const tool = {
			name: 'rooms_get',
			description: 'Get rooms',
			inputSchema: { type: 'object' },
			path: '/api/v1/rooms.get',
			method: 'get' as const,
		};

		await expect(dispatchTool(tool, {}, auth, undefined, responseBudget)).to.eventually.deep.include({ body: 'abc' });
		await expect(dispatchTool(tool, {}, auth, undefined, responseBudget)).to.be.rejectedWith(
			'MCP batch response exceeds the 5 bytes limit',
		);
	});
});
