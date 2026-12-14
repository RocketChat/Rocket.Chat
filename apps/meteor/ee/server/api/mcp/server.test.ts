import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import type { McpAuth } from './server';

const getCuratedTools = sinon.stub();
const getExtendedTools = sinon.stub();
const dispatchTool = sinon.stub();

const settings = { get: sinon.stub<[string], unknown>() };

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

	before(async () => {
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
		({ handleRpcMessage, isJsonRpcRequest } = await import('./server'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		settings.get.returns(false);
		getCuratedTools.reset();
		getCuratedTools.returns([tool]);
		getExtendedTools.reset();
		getExtendedTools.returns([]);
		dispatchTool.reset();
	});

	it('rejects malformed JSON-RPC messages without throwing', async () => {
		expect(isJsonRpcRequest({ jsonrpc: '2.0', method: 'ping' })).to.equal(true);
		expect(isJsonRpcRequest({ jsonrpc: '1.0', method: 'ping' })).to.equal(false);
		expect(isJsonRpcRequest({ jsonrpc: '2.0', id: null, method: 'ping' })).to.equal(false);

		await expect(handleRpcMessage(null, auth)).to.eventually.deep.equal({
			jsonrpc: '2.0',
			id: null,
			error: { code: -32600, message: 'Invalid Request' },
		});
	});

	it('returns server capabilities during initialization', async () => {
		await expect(
			handleRpcMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: initializeParams }, auth),
		).to.eventually.deep.equal({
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
		sinon.assert.match(
			await handleRpcMessage(
				{
					jsonrpc: '2.0',
					id: 2,
					method: 'initialize',
					params: { ...initializeParams, protocolVersion: 'unsupported' },
				},
				auth,
			),
			{ result: { protocolVersion: '2025-11-25' } },
		);
	});

	it('rejects initialize requests without the required client information', async () => {
		sinon.assert.match(
			await handleRpcMessage({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2025-11-25' } }, auth),
			{ error: { code: -32602, message: 'Invalid initialize parameters' } },
		);
	});

	it('lists the curated toolset by default', async () => {
		const response = await handleRpcMessage({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, auth);

		expect(getCuratedTools.callCount).to.equal(1);
		expect(getExtendedTools.called).to.be.false;
		expect(response).to.have.nested.property('result.tools').with.lengthOf(1);
		expect(response).to.have.nested.property('result.tools[0].name', tool.name);
	});

	it('lists the extended toolset when enabled', async () => {
		settings.get.returns(true);
		getExtendedTools.returns([extendedTool]);

		const response = await handleRpcMessage({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, auth);

		expect(getExtendedTools.callCount).to.equal(1);
		expect(getCuratedTools.called).to.be.false;
		expect(response).to.have.nested.property('result.tools').with.lengthOf(1);
		expect(response).to.have.nested.property('result.tools[0].name', extendedTool.name);
	});

	it('validates tool call parameters before dispatch', async () => {
		sinon.assert.match(
			await handleRpcMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: tool.name, arguments: [] } }, auth),
			{ error: { code: -32602 } },
		);
		expect(dispatchTool.called).to.be.false;
	});

	it('dispatches a known tool as the authenticated user', async () => {
		dispatchTool.resolves({ ok: true, status: 200, body: { message: { _id: 'message-id' } } });

		const response = await handleRpcMessage(
			{ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: tool.name, arguments: { msgId: 'message-id' } } },
			auth,
			'192.0.2.1',
		);

		sinon.assert.calledWithExactly(dispatchTool, tool, { msgId: 'message-id' }, auth, '192.0.2.1', undefined);
		expect(response).to.deep.equal({
			jsonrpc: '2.0',
			id: 4,
			result: {
				content: [{ type: 'text', text: JSON.stringify({ message: { _id: 'message-id' } }) }],
				isError: false,
			},
		});
	});

	it('returns a file a tool reads as the file itself', async () => {
		const getFileTool = { ...tool, name: 'get_rooms_getFile', path: '/api/v1/rooms.getFile' };
		const file = { _id: 'file-id', name: 'logo.png', type: 'image/png', size: 4, rid: 'room-id' };
		getCuratedTools.returns([getFileTool]);
		dispatchTool.resolves({ ok: true, status: 200, body: { success: true, file, content: 'cG5nIQ==' } });

		const response = await handleRpcMessage(
			{ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: getFileTool.name, arguments: { fileId: 'file-id' } } },
			auth,
		);

		expect(response).to.deep.equal({
			jsonrpc: '2.0',
			id: 7,
			result: {
				content: [
					{ type: 'text', text: JSON.stringify({ file }) },
					{ type: 'image', data: 'cG5nIQ==', mimeType: 'image/png' },
				],
				isError: false,
			},
		});
	});

	it('marks unsuccessful REST responses as tool errors', async () => {
		dispatchTool.resolves({ ok: false, status: 403, body: { error: 'Forbidden' } });

		const response = await handleRpcMessage(
			{ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: tool.name, arguments: {} } },
			auth,
		);

		expect(response).to.have.nested.property('result.isError', true);
		expect(response).to.have.nested.property('result.content').with.lengthOf(1);
		expect(response).to.have.nested.property('result.content[0].text', JSON.stringify({ error: 'Forbidden' }));
	});

	it('returns thrown dispatch failures as tool errors', async () => {
		dispatchTool.rejects(new Error('Connection failed'));

		const response = await handleRpcMessage(
			{ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: tool.name, arguments: {} } },
			auth,
		);

		expect(response).to.have.nested.property('result.isError', true);
		expect(response).to.have.nested.property('result.content').with.lengthOf(1);
		expect(response).to.have.nested.property('result.content[0].text', 'Tool execution failed: Connection failed');
	});

	it('rejects unknown tools without dispatching', async () => {
		sinon.assert.match(
			await handleRpcMessage({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'unknown', arguments: {} } }, auth),
			{ error: { code: -32602, message: 'Unknown tool: unknown' } },
		);
		expect(dispatchTool.called).to.be.false;
	});

	it('does not reply to notifications', async () => {
		await expect(handleRpcMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, auth)).to.eventually.be.null;
		await expect(handleRpcMessage({ jsonrpc: '2.0', method: 'unknown/notification' }, auth)).to.eventually.be.null;
	});
});
