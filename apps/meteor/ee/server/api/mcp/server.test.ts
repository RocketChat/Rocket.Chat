import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'expect';
import { fn } from 'jest-mock';

import type { McpAuth } from './server';
import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const getCuratedTools = fn();
const getExtendedTools = fn();
const dispatchTool = fn<(...args: unknown[]) => Promise<unknown>>();

const settings = { get: fn<(key: string) => unknown>() };

const auth: McpAuth = {
	userId: 'user-id',
	authToken: 'auth-token',
};

const tool = {
	name: 'get_chat_getMessage',
	description: 'Get a message',
	inputSchema: { type: 'object' },
	path: '/api/v1/chat.getMessage',
	method: 'get' as const,
};

const extendedTool = {
	...tool,
	name: 'get_chat_search',
	description: 'Search messages',
	path: '/api/v1/chat.search',
};

const initializeParams = {
	protocolVersion: '2025-06-18',
	capabilities: {},
	clientInfo: { name: 'test-client', version: '1.0.0' },
};

describe('MCP JSON-RPC server', () => {
	let handleRpcMessage: (typeof import('./server'))['handleRpcMessage'];
	let isJsonRpcRequest: (typeof import('./server'))['isJsonRpcRequest'];

	before(() => {
		mock.module('./catalog', {
			exports: {
				getCuratedTools,
				getExtendedTools,
			},
		});
		mock.module('./dispatch', { exports: { dispatchTool } });
		mock.module('../../../../server/api/lib/getTrimmedServerVersion', {
			exports: {
				getTrimmedServerVersion: () => '9.0',
			},
		});
		mock.module('../../../../server/settings/cached', { exports: { settings } });
		({ handleRpcMessage, isJsonRpcRequest } = requireFresh<typeof import('./server')>(require, './server', './transport'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		settings.get.mockReturnValue(false);
		getCuratedTools.mockReset().mockReturnValue([tool]);
		getExtendedTools.mockReset().mockReturnValue([]);
		dispatchTool.mockReset();
	});

	it('rejects malformed JSON-RPC messages without throwing', async () => {
		expect(isJsonRpcRequest({ jsonrpc: '2.0', method: 'ping' })).toBe(true);
		expect(isJsonRpcRequest({ jsonrpc: '1.0', method: 'ping' })).toBe(false);
		expect(isJsonRpcRequest({ jsonrpc: '2.0', id: null, method: 'ping' })).toBe(false);

		await expect(handleRpcMessage(null, auth)).resolves.toEqual({
			jsonrpc: '2.0',
			id: null,
			error: { code: -32600, message: 'Invalid Request' },
		});
	});

	it('returns server capabilities during initialization', async () => {
		await expect(handleRpcMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: initializeParams }, auth)).resolves.toEqual({
			jsonrpc: '2.0',
			id: 1,
			result: {
				protocolVersion: '2025-06-18',
				capabilities: { tools: { listChanged: false } },
				serverInfo: { name: 'rocketchat', version: '9.0' },
			},
		});
	});

	it('falls back to the latest supported version when negotiation fails', async () => {
		await expect(
			handleRpcMessage(
				{
					jsonrpc: '2.0',
					id: 2,
					method: 'initialize',
					params: { ...initializeParams, protocolVersion: 'unsupported' },
				},
				auth,
			),
		).resolves.toMatchObject({ result: { protocolVersion: '2025-11-25' } });
	});

	it('rejects initialize requests without the required client information', async () => {
		await expect(
			handleRpcMessage({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2025-11-25' } }, auth),
		).resolves.toMatchObject({ error: { code: -32602, message: 'Invalid initialize parameters' } });
	});

	it('lists the curated toolset by default', async () => {
		const response = await handleRpcMessage({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, auth);

		expect(getCuratedTools).toHaveBeenCalledTimes(1);
		expect(getExtendedTools).not.toHaveBeenCalled();
		expect(response).toMatchObject({ result: { tools: [{ name: tool.name }] } });
	});

	it('lists the extended toolset when enabled', async () => {
		settings.get.mockReturnValue(true);
		getExtendedTools.mockReturnValue([extendedTool]);

		const response = await handleRpcMessage({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, auth);

		expect(getExtendedTools).toHaveBeenCalledTimes(1);
		expect(getCuratedTools).not.toHaveBeenCalled();
		expect(response).toMatchObject({ result: { tools: [{ name: extendedTool.name }] } });
	});

	it('validates tool call parameters before dispatch', async () => {
		await expect(
			handleRpcMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: tool.name, arguments: [] } }, auth),
		).resolves.toMatchObject({ error: { code: -32602 } });
		expect(dispatchTool).not.toHaveBeenCalled();
	});

	it('dispatches a known tool as the authenticated user', async () => {
		dispatchTool.mockResolvedValue({ ok: true, status: 200, body: { message: { _id: 'message-id' } } });

		const response = await handleRpcMessage(
			{ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: tool.name, arguments: { msgId: 'message-id' } } },
			auth,
			'192.0.2.1',
		);

		expect(dispatchTool).toHaveBeenCalledWith(tool, { msgId: 'message-id' }, auth, '192.0.2.1', undefined);
		expect(response).toEqual({
			jsonrpc: '2.0',
			id: 4,
			result: {
				content: [{ type: 'text', text: JSON.stringify({ message: { _id: 'message-id' } }) }],
				isError: false,
			},
		});
	});

	it('marks unsuccessful REST responses as tool errors', async () => {
		dispatchTool.mockResolvedValue({ ok: false, status: 403, body: { error: 'Forbidden' } });

		await expect(
			handleRpcMessage({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: tool.name, arguments: {} } }, auth),
		).resolves.toMatchObject({ result: { isError: true, content: [{ text: JSON.stringify({ error: 'Forbidden' }) }] } });
	});

	it('returns thrown dispatch failures as tool errors', async () => {
		dispatchTool.mockRejectedValue(new Error('Connection failed'));

		await expect(
			handleRpcMessage({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: tool.name, arguments: {} } }, auth),
		).resolves.toMatchObject({ result: { isError: true, content: [{ text: 'Tool execution failed: Connection failed' }] } });
	});

	it('rejects unknown tools without dispatching', async () => {
		await expect(
			handleRpcMessage({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'unknown', arguments: {} } }, auth),
		).resolves.toMatchObject({ error: { code: -32602, message: 'Unknown tool: unknown' } });
		expect(dispatchTool).not.toHaveBeenCalled();
	});

	it('does not reply to notifications', async () => {
		await expect(handleRpcMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, auth)).resolves.toBeNull();
		await expect(handleRpcMessage({ jsonrpc: '2.0', method: 'unknown/notification' }, auth)).resolves.toBeNull();
	});
});
