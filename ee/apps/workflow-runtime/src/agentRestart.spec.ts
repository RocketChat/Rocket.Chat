import { setTimeout as sleep } from 'node:timers/promises';

import { createHarness } from './fixtures/agentHarness';
import { startModelServer } from './fixtures/fakeServers';
import type { ModelReply } from './fixtures/fakeServers';

const agent = { name: 'Support', instructions: 'Old instructions.', provider: 'local', model: 'fake' };

describe('agents and restarts', () => {
	// Recovery waits for the lease of the killed process to lapse
	jest.setTimeout(240_000);

	let harness: Awaited<ReturnType<typeof createHarness>>;
	let model: Awaited<ReturnType<typeof startModelServer>>;
	let reply: ModelReply;

	const writeConfig = (agents: Record<string, unknown>) =>
		harness.writeConfig({ providers: { local: { url: `${model.url}/v1` } }, agents });

	beforeAll(async () => {
		harness = await createHarness();
		model = await startModelServer(() => reply);
	});

	afterAll(async () => {
		await harness?.stop();
		await model?.close();
	});

	beforeEach(() => {
		reply = { text: 'Done.' };
		model.requests.length = 0;
		writeConfig({ support: agent });
	});

	it('should repeat the agent turn of a process killed during the model call', async () => {
		reply = 'hang';
		const first = await harness.startRuntime();
		const runId = await first.startRun('run-agent', { agentId: 'support', message: 'How do I fix it?' });
		while (!model.requests.length) {
			await sleep(50);
		}
		await first.kill();

		reply = { text: 'Done.' };
		const second = await harness.startRuntime();

		await expect(second.waitForRun('run-agent', runId, 'success')).resolves.toEqual({ status: 'success', result: { text: 'Done.' } });
		expect(model.requests).toHaveLength(2);
		expect(model.requests[1].messages).toEqual(model.requests[0].messages);
		await second.kill();
	});

	it('should use the new instructions when a paused run calls an agent after a restart', async () => {
		const first = await harness.startRuntime();
		const runId = await first.startRun('review', {});
		await first.waitForRun('review', runId, 'suspended');
		await first.kill();

		writeConfig({ support: { ...agent, instructions: 'New instructions.' } });
		const second = await harness.startRuntime();
		await second.call('resumeRun', { workflowId: 'review', runId, payload: {} });
		await second.waitForRun('review', runId, 'success');

		expect(model.requests).toHaveLength(1);
		expect(model.requests[0].messages).toContainEqual({ role: 'system', content: 'New instructions.' });
		await second.kill();
	});

	it('should accept an agent added to the config file only after a restart', async () => {
		const input = { agentId: 'sales', message: 'Hello' };
		const first = await harness.startRuntime();
		writeConfig({ support: agent, sales: agent });

		const rejected = await first.startRun('run-agent', input);
		await expect(first.waitForRun('run-agent', rejected, 'failed')).resolves.toMatchObject({
			error: { message: 'Agent "sales" does not exist' },
		});
		await first.kill();

		const second = await harness.startRuntime();
		const accepted = await second.startRun('run-agent', input);

		await expect(second.waitForRun('run-agent', accepted, 'success')).resolves.toMatchObject({ result: { text: 'Done.' } });
		await second.kill();
	});
});
