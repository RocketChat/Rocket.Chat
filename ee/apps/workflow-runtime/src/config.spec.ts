import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadConfig } from './config';

const validConfig = {
	providers: {
		openai: { apiKeyEnv: 'OPENAI_API_KEY' },
		local: { url: 'http://llm.internal/v1' },
	},
	mcpServers: {
		docs: { url: 'https://docs.example.com/mcp', headersEnv: { Authorization: 'DOCS_MCP_AUTH' } },
	},
	agents: {
		support: {
			name: 'Support',
			instructions: 'Answer in one paragraph.',
			provider: 'openai',
			model: 'gpt-4.1',
			mcpServers: ['docs'],
		},
	},
};

const secrets = { OPENAI_API_KEY: 'sk-secret', DOCS_MCP_AUTH: 'Bearer secret' };

describe('loadConfig', () => {
	let dir: string;
	let path: string;

	beforeAll(() => {
		dir = mkdtempSync(join(tmpdir(), 'workflow-runtime-config-'));
		path = join(dir, 'config.json');
	});

	afterAll(() => {
		rmSync(dir, { recursive: true, force: true });
	});

	const load = (content: unknown, env: NodeJS.ProcessEnv = secrets) => {
		writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));

		return loadConfig({ WORKFLOW_RUNTIME_CONFIG_PATH: path, ...env });
	};

	it('should resolve the secrets from the environment', () => {
		expect(load(validConfig)).toEqual({
			providers: { openai: { apiKey: 'sk-secret' }, local: { url: 'http://llm.internal/v1' } },
			mcpServers: { docs: { url: 'https://docs.example.com/mcp', headers: { Authorization: 'Bearer secret' } } },
			agents: validConfig.agents,
		});
	});

	it('should name the variable of the config path when it is not set', () => {
		expect(() => loadConfig({})).toThrow('WORKFLOW_RUNTIME_CONFIG_PATH is not set');
	});

	it('should not quote a malformed file', () => {
		expect(() => load('{ "apiKey": sk-secret }')).toThrow(new Error(`Config file ${path} is not valid JSON`));
	});

	it('should name the agent and the undefined MCP server', () => {
		expect(() => load({ ...validConfig, mcpServers: {} })).toThrow('agent "support" names undefined MCP server "docs"');
	});

	it('should name the MCP server header variable that is not set', () => {
		expect(() => load(validConfig, { OPENAI_API_KEY: 'sk-secret' })).toThrow(
			'MCP server "docs": environment variable DOCS_MCP_AUTH is not set',
		);
	});

	it('should reject an MCP server URL that is not http or https', () => {
		expect(() => load({ mcpServers: { docs: { url: 'file:///bin/sh' } } })).toThrow('mcpServers.docs.url');
	});

	it('should reject an unknown setting', () => {
		expect(() => load({ providers: { openai: { apiKey: 'sk-secret' } } })).toThrow('providers.openai: Unrecognized key: "apiKey"');
	});
});
