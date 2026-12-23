/** Fake OpenAI-compatible and MCP servers for the agent specs. */
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type ModelRequest = {
	authorization?: string;
	messages: { role: string; content: unknown }[];
	tools?: { function: { name: string } }[];
};

export type ModelReply = { text: string } | { toolCall: string } | { status: number; message: string } | 'hang';

const listen = async (handle: (req: IncomingMessage, body: string, res: ServerResponse) => void) => {
	const server = createServer((req, res) => {
		let body = '';
		req.on('data', (chunk) => {
			body += chunk;
		});
		req.on('end', () => handle(req, body, res));
	});
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');

	return {
		url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
		close: async () => {
			server.closeAllConnections();
			server.close();
		},
	};
};

const sendJson = (res: ServerResponse, status: number, body: unknown) => {
	res.writeHead(status, { 'content-type': 'application/json' });
	res.end(JSON.stringify(body));
};

export const startModelServer = async (reply: (request: ModelRequest) => ModelReply) => {
	const requests: ModelRequest[] = [];

	const server = await listen((req, body, res) => {
		const { messages, tools, stream, model } = JSON.parse(body);
		const request = { authorization: req.headers.authorization, messages, tools };
		requests.push(request);

		const answer = reply(request);
		if (answer === 'hang') {
			return;
		}

		if ('status' in answer) {
			return sendJson(res, answer.status, { error: { message: answer.message, type: 'invalid_request_error' } });
		}

		const toolCalls =
			'toolCall' in answer
				? [{ index: 0, id: 'call_1', type: 'function', function: { name: answer.toolCall, arguments: '{}' } }]
				: undefined;
		const message = { role: 'assistant', ...('text' in answer ? { content: answer.text } : { content: null, tool_calls: toolCalls }) };
		const finishReason = toolCalls ? 'tool_calls' : 'stop';
		const base = { id: 'completion', created: 0, model };

		if (!stream) {
			return sendJson(res, 200, {
				...base,
				object: 'chat.completion',
				choices: [{ index: 0, message, finish_reason: finishReason }],
			});
		}

		res.writeHead(200, { 'content-type': 'text/event-stream' });
		for (const choice of [
			{ index: 0, delta: message, finish_reason: null },
			{ index: 0, delta: {}, finish_reason: finishReason },
		]) {
			res.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [choice] })}\n\n`);
		}
		res.end('data: [DONE]\n\n');
	});

	return { ...server, requests };
};

/** An MCP server that refuses every request, and quotes the token it got without the auth scheme. */
export const startRejectingMcpServer = () =>
	listen((req, _body, res) => {
		const token = req.headers.authorization?.split(' ').pop();
		sendJson(res, 401, { error: 'invalid_token', error_description: `The token ${token} is not valid` });
	});

/** A stateless Streamable HTTP server with one tool, `search`. */
export const startMcpServer = async () => {
	const calls: { name: string; authorization?: string }[] = [];

	const server = await listen((req, body, res) => {
		if (req.method !== 'POST') {
			res.writeHead(405).end();
			return;
		}

		const { id, method, params } = JSON.parse(body);
		if (id === undefined) {
			res.writeHead(202).end();
			return;
		}

		const respond = (result: unknown) => sendJson(res, 200, { jsonrpc: '2.0', id, result });

		switch (method) {
			case 'initialize':
				return respond({
					protocolVersion: params.protocolVersion,
					capabilities: { tools: {} },
					serverInfo: { name: 'docs', version: '1.0.0' },
				});
			case 'tools/list':
				return respond({ tools: [{ name: 'search', description: 'Searches the docs', inputSchema: { type: 'object' } }] });
			case 'tools/call':
				calls.push({ name: params.name, authorization: req.headers.authorization });
				return respond({ content: [{ type: 'text', text: 'Found: restart the service' }] });
			default:
				return sendJson(res, 200, { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
		}
	});

	return { ...server, calls };
};
