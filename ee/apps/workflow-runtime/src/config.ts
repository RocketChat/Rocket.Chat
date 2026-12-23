import { readFileSync } from 'node:fs';

import { z } from 'zod';

const httpUrl = z.url({ protocol: /^https?$/ });

const envName = z.string().min(1);

const providerSchema = z.strictObject({
	url: httpUrl.optional(),
	apiKeyEnv: envName.optional(),
});

const mcpServerSchema = z.strictObject({
	url: httpUrl,
	headersEnv: z.record(z.string(), envName).default({}),
});

const agentSchema = z.strictObject({
	name: z.string().min(1),
	instructions: z.string().min(1),
	provider: z.string(),
	model: z.string().min(1),
	mcpServers: z.array(z.string()).default([]),
});

const configSchema = z
	.strictObject({
		providers: z.record(z.string(), providerSchema).default({}),
		mcpServers: z.record(z.string(), mcpServerSchema).default({}),
		agents: z.record(z.string(), agentSchema).default({}),
	})
	.superRefine(({ providers, mcpServers, agents }, ctx) => {
		for (const [id, agent] of Object.entries(agents)) {
			if (!Object.hasOwn(providers, agent.provider)) {
				ctx.addIssue({
					code: 'custom',
					path: ['agents', id, 'provider'],
					message: `agent "${id}" names undefined provider "${agent.provider}"`,
				});
			}

			for (const server of agent.mcpServers) {
				if (!Object.hasOwn(mcpServers, server)) {
					ctx.addIssue({
						code: 'custom',
						path: ['agents', id, 'mcpServers'],
						message: `agent "${id}" names undefined MCP server "${server}"`,
					});
				}
			}
		}
	});

export type ProviderConfig = {
	url?: string;
	apiKey?: string;
};

export type McpServerConfig = {
	url: string;
	headers: Record<string, string>;
};

export type AgentConfig = z.infer<typeof agentSchema>;

export type Config = {
	providers: Record<string, ProviderConfig>;
	mcpServers: Record<string, McpServerConfig>;
	agents: Record<string, AgentConfig>;
};

const readJson = (path: string): unknown => {
	let content: string;
	try {
		content = readFileSync(path, 'utf8');
	} catch (err) {
		throw new Error(`Config file ${path} cannot be read: ${(err as NodeJS.ErrnoException).code}`, { cause: err });
	}

	try {
		return JSON.parse(content);
	} catch {
		// The parser's message quotes the file, so it stays out of the error
		throw new Error(`Config file ${path} is not valid JSON`);
	}
};

export const mapValues = <T, U>(record: Record<string, T>, map: (value: T, key: string) => U): Record<string, U> =>
	Object.fromEntries(Object.entries(record).map(([key, value]) => [key, map(value, key)]));

/**
 * Loads the runtime config with its secrets resolved. Throws an error that names
 * the faulty entry or setting, and never a secret value.
 */
export const loadConfig = (env: NodeJS.ProcessEnv): Config => {
	const path = env.WORKFLOW_RUNTIME_CONFIG_PATH;
	if (!path) {
		throw new Error('WORKFLOW_RUNTIME_CONFIG_PATH is not set');
	}

	const parsed = configSchema.safeParse(readJson(path));
	if (!parsed.success) {
		const issues = parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`);

		throw new Error(`Config file ${path} is invalid: ${issues.join('; ')}`);
	}

	const readSecret = (name: string, owner: string): string => {
		const value = env[name];
		if (!value) {
			throw new Error(`${owner}: environment variable ${name} is not set`);
		}

		return value;
	};

	const { providers, mcpServers, agents } = parsed.data;

	return {
		providers: mapValues(providers, ({ url, apiKeyEnv }, id) => ({
			...(url && { url }),
			...(apiKeyEnv && { apiKey: readSecret(apiKeyEnv, `provider "${id}"`) }),
		})),
		mcpServers: mapValues(mcpServers, ({ url, headersEnv }, id) => ({
			url,
			headers: mapValues(headersEnv, (name) => readSecret(name, `MCP server "${id}"`)),
		})),
		agents,
	};
};
