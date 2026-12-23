import { setTimeout as sleep } from 'node:timers/promises';

import { createHarness } from './fixtures/agentHarness';
import { startMcpServer, startModelServer, startRejectingMcpServer } from './fixtures/fakeServers';
import type { ModelRequest } from './fixtures/fakeServers';

const API_KEY = 'sk-secret-api-key';

const QUOTED_KEY = 'sk-quoted-api-key';
const DENIED_TOKEN = 'denied-mcp-token';
const LOOP_INSTRUCTIONS = 'Search forever.';

const agent = { name: 'Support', instructions: 'Answer in one paragraph.', provider: 'local', model: 'fake' };

describe('run-agent', () => {
	jest.setTimeout(120_000);

	let harness: Awaited<ReturnType<typeof createHarness>>;
	let model: Awaited<ReturnType<typeof startModelServer>>;
	let mcp: Awaited<ReturnType<typeof startMcpServer>>;
	let rejectingMcp: Awaited<ReturnType<typeof startRejectingMcpServer>>;
	let runtime: Awaited<ReturnType<Awaited<ReturnType<typeof createHarness>>['startRuntime']>>;

	const answerWithTool = ({ messages }: ModelRequest) =>
		messages.some(({ role }) => role === 'tool') ? { text: 'Restart the service.' } : { toolCall: 'docs_search' };

	beforeAll(async () => {
		harness = await createHarness();
		mcp = await startMcpServer();
		rejectingMcp = await startRejectingMcpServer();
		model = await startModelServer((request) => {
			if (request.authorization === `Bearer ${API_KEY}`) {
				// Some providers quote the key that they reject
				return { status: 401, message: `Incorrect API key provided: ${API_KEY}` };
			}

			if (request.messages.some(({ content }) => content === LOOP_INSTRUCTIONS)) {
				return { toolCall: 'docs_search' };
			}

			if (request.authorization === `Bearer ${QUOTED_KEY}`) {
				return { text: `The key is ${QUOTED_KEY}.` };
			}

			return answerWithTool(request);
		});

		harness.writeConfig({
			providers: {
				local: { url: `${model.url}/v1` },
				rejecting: { url: `${model.url}/v1`, apiKeyEnv: 'REJECTED_KEY' },
				quoting: { url: `${model.url}/v1`, apiKeyEnv: 'QUOTED_KEY' },
			},
			mcpServers: {
				docs: { url: `${mcp.url}/mcp`, headersEnv: { Authorization: 'DOCS_MCP_AUTH' } },
				down: { url: 'http://127.0.0.1:1/mcp' },
				denied: { url: `${rejectingMcp.url}/mcp`, headersEnv: { Authorization: 'DENIED_MCP_AUTH' } },
			},
			agents: {
				support: { ...agent, mcpServers: ['docs'] },
				locked: { ...agent, provider: 'rejecting' },
				quoting: { ...agent, provider: 'quoting' },
				isolated: { ...agent, mcpServers: ['down'] },
				refused: { ...agent, mcpServers: ['denied'] },
				looping: { ...agent, instructions: LOOP_INSTRUCTIONS, mcpServers: ['docs'] },
			},
		});
		runtime = await harness.startRuntime({
			REJECTED_KEY: API_KEY,
			QUOTED_KEY,
			DOCS_MCP_AUTH: 'Bearer mcp-token',
			DENIED_MCP_AUTH: `Bearer ${DENIED_TOKEN}`,
		});
	});

	afterAll(async () => {
		await harness?.stop();
		await model?.close();
		await mcp?.close();
		await rejectingMcp?.close();
	});

	const runAgent = async (agentId: string, status: 'success' | 'failed') => {
		const runId = await runtime.startRun('run-agent', { agentId, message: 'How do I fix it?' });

		return { runId, run: await runtime.waitForRun('run-agent', runId, status) };
	};

	const findLogLine = async (runId: string) => {
		for (;;) {
			const line = runtime
				.output()
				.split('\n')
				.find((entry) => entry.includes('"Run failed"') && entry.includes(runId));
			if (line) {
				return JSON.parse(line);
			}

			await sleep(50);
		}
	};

	it('should call a tool of the MCP server and end with the text of the agent', async () => {
		const { run } = await runAgent('support', 'success');

		expect(run).toEqual({ status: 'success', result: { text: 'Restart the service.' } });
		expect(mcp.calls).toEqual([{ name: 'search', authorization: 'Bearer mcp-token' }]);
		expect(model.requests[0].tools?.map((tool) => tool.function.name)).toContain('docs_search');
		expect(JSON.stringify(model.requests[1].messages)).toContain('Found: restart the service');
	});

	it('should fail with an error that names the unknown agent and log the run', async () => {
		const { runId, run } = await runAgent('sales', 'failed');

		expect(run).toMatchObject({ error: { message: 'Agent "sales" does not exist' } });
		await expect(findLogLine(runId)).resolves.toMatchObject({
			msg: 'Run failed',
			workflowId: 'run-agent',
			runId,
			error: 'Agent "sales" does not exist',
		});
	});

	it('should fail with an error that names the unreachable MCP server and keep running', async () => {
		const { run } = await runAgent('isolated', 'failed');

		expect(run.error?.message).toContain('MCP server "down" is unavailable');
		await expect(runAgent('support', 'success')).resolves.toBeDefined();
	});

	it('should keep a rejected API key out of the log and the stored run', async () => {
		const { runId, run } = await runAgent('locked', 'failed');

		expect(run.error?.message).toContain('Agent "locked" failed: Incorrect API key provided: [REDACTED]');
		await findLogLine(runId);

		const stored = await harness.dumpStore();
		expect(stored).toContain(runId);
		expect(stored).not.toContain(API_KEY);
		expect(stored).not.toContain('mcp-token');
		expect(runtime.output()).not.toContain(API_KEY);
		expect(runtime.output()).not.toContain('mcp-token');
	});

	it('should keep an API key that the answer quotes out of the result, the log and the stored run', async () => {
		const { runId, run } = await runAgent('quoting', 'success');

		expect(run).toEqual({ status: 'success', result: { text: 'The key is [REDACTED].' } });

		const stored = await harness.dumpStore();
		expect(stored).toContain(runId);
		expect(stored).not.toContain(QUOTED_KEY);
		expect(runtime.output()).not.toContain(QUOTED_KEY);
	});

	it('should keep a token that an MCP server quotes out of the log and the stored run', async () => {
		const { runId, run } = await runAgent('refused', 'failed');

		expect(run.error?.message).toContain('MCP server "denied" is unavailable');
		await findLogLine(runId);

		const stored = await harness.dumpStore();
		expect(stored).toContain(runId);
		// The token is part of the full header value, so this covers both
		expect(stored).not.toContain(DENIED_TOKEN);
		expect(runtime.output()).not.toContain(DENIED_TOKEN);
		// The response body, which a serialized error carries as a string
		expect(runtime.output()).not.toContain('error_description');
	});

	it('should fail a turn that reaches the step limit on tool calls', async () => {
		const { run } = await runAgent('looping', 'failed');

		expect(run.error?.message).toMatch(/^Agent "looping" failed: .*step limit of \d+/);
	});
});
