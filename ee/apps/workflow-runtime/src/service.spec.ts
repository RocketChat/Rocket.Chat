import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const agent = { name: 'Support', instructions: 'Answer in one paragraph.', provider: 'openai', model: 'gpt-4.1' };

describe('service startup', () => {
	jest.setTimeout(60_000);

	let dir: string;
	let path: string;

	beforeAll(() => {
		dir = mkdtempSync(join(tmpdir(), 'workflow-runtime-service-'));
		path = join(dir, 'config.json');
	});

	afterAll(() => {
		rmSync(dir, { recursive: true, force: true });
	});

	const start = (configPath: string) =>
		spawnSync(process.execPath, [require.resolve('tsx/cli'), resolve(__dirname, 'service.ts')], {
			env: { PATH: process.env.PATH, NODE_ENV: 'production', WORKFLOW_RUNTIME_CONFIG_PATH: configPath },
			encoding: 'utf8',
			timeout: 50_000,
		});

	const startWith = (config: unknown) => {
		writeFileSync(path, JSON.stringify(config));

		return start(path);
	};

	it('should exit with an error that names the path of a missing config file', () => {
		const missing = join(dir, 'missing.json');

		const { status, stdout } = start(missing);

		expect(status).toBe(1);
		expect(stdout).toContain(missing);
	});

	it('should exit with an error that names the agent and its undefined provider', () => {
		const { status, stdout } = startWith({ agents: { support: agent } });

		expect(status).toBe(1);
		expect(stdout).toContain('agent \\"support\\" names undefined provider \\"openai\\"');
	});

	it('should exit with an error that names the provider and its unset variable', () => {
		const { status, stdout } = startWith({ providers: { openai: { apiKeyEnv: 'OPENAI_API_KEY' } }, agents: { support: agent } });

		expect(status).toBe(1);
		expect(stdout).toContain('provider \\"openai\\": environment variable OPENAI_API_KEY is not set');
	});

	it('should exit with an error that names an MCP server defined by a command', () => {
		const { status, stdout } = startWith({ mcpServers: { docs: { command: 'npx' } } });

		expect(status).toBe(1);
		expect(stdout).toContain('mcpServers.docs');
	});
});
