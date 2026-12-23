import { Agent } from '@mastra/core/agent';
import type { IMastraLogger } from '@mastra/core/logger';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import { MCPClient } from '@mastra/mcp';
import { Logger } from '@rocket.chat/logger';
import { z } from 'zod';

import { mapValues } from './config';
import type { Config } from './config';
import type { Redact } from './logger';

export const createAgents = ({ providers, agents }: Config): Record<string, Agent> =>
	mapValues(
		agents,
		({ name, instructions, provider, model }, id) =>
			new Agent({ id, name, instructions, model: { providerId: provider, modelId: model, ...providers[provider] } }),
	);

const createMcpClients = ({ mcpServers }: Config, mastraLogger: IMastraLogger): Record<string, MCPClient> =>
	mapValues(mcpServers, ({ url, headers }, id) => {
		const client = new MCPClient({
			id,
			servers: { [id]: { url: new URL(url), requestInit: { headers } } },
			// The hooks would end the process before the broker finishes its shutdown
			registerProcessHooks: false,
		});
		client.__setLogger(mastraLogger);

		return client;
	});

/** The built-in workflow that runs one turn of a configured agent, with the tools of its MCP servers. */
export const createRunAgentWorkflow = (config: Config, mastraLogger: IMastraLogger, redact: Redact) => {
	const logger = new Logger('WorkflowRuntime');
	const clients = createMcpClients(config, mastraLogger);

	const listToolsets = async (servers: string[]) =>
		Object.fromEntries(
			await Promise.all(
				servers.map(async (server) => {
					const { tools, errors } = await clients[server].listToolsWithErrors();
					if (errors[server]) {
						throw new Error(`MCP server "${server}" is unavailable: ${errors[server]}`);
					}

					return [server, tools] as const;
				}),
			),
		);

	const schemas = {
		inputSchema: z.object({ agentId: z.string(), message: z.string().min(1) }),
		outputSchema: z.object({ text: z.string() }),
	};

	const generate = createStep({
		id: 'generate',
		...schemas,
		execute: async ({ inputData: { agentId, message }, mastra, abortSignal }) => {
			if (!Object.hasOwn(config.agents, agentId)) {
				throw new Error(`Agent "${agentId}" does not exist`);
			}

			try {
				const toolsets = await listToolsets(config.agents[agentId].mcpServers);
				const { text, finishReason, steps } = await mastra.getAgent(agentId).generate(message, { toolsets, abortSignal });
				// The step limit ends a turn on tool calls, and Mastra reports no error for it
				if (finishReason === 'tool-calls') {
					throw new Error(`The turn reached its step limit of ${steps.length} without a final text`);
				}

				return { text: redact(text) };
			} catch (err) {
				// A new error, because Mastra stores the run with all properties of the one it gets
				// oxlint-disable-next-line preserve-caught-error -- a `cause` would put the secrets of the provider error in the stored run
				throw new Error(redact(`Agent "${agentId}" failed: ${err instanceof Error ? err.message : String(err)}`));
			}
		},
	});

	return createWorkflow({
		id: 'run-agent',
		...schemas,
		options: {
			onError: ({ workflowId, runId, error }) => {
				logger.error({ msg: 'Run failed', workflowId, runId, error: error?.message });
			},
		},
	})
		.then(generate)
		.commit();
};
