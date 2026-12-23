import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

describe('recovery after a killed process', () => {
	// Recovery waits for the lease of the killed process to lapse
	jest.setTimeout(240_000);

	let mongo: MongoMemoryReplSet;
	let client: MongoClient;
	let dir: string;
	let marker: string;
	const children: ChildProcess[] = [];

	beforeAll(async () => {
		dir = mkdtempSync(join(tmpdir(), 'workflow-runtime-recovery-'));
		marker = join(dir, 'steps.log');
		mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		client = await MongoClient.connect(mongo.getUri());
	});

	afterAll(async () => {
		children.forEach((child) => child.kill('SIGKILL'));
		await client?.close();
		await mongo?.stop();
		rmSync(dir, { recursive: true, force: true });
	});

	const startProcess = (args: string[], env: NodeJS.ProcessEnv = {}) => {
		const child = spawn(
			process.execPath,
			['--import', require.resolve('tsx'), resolve(__dirname, 'fixtures/recoveryProcess.ts'), ...args],
			{
				env: { PATH: process.env.PATH, NODE_ENV: 'production', MONGO_URL: mongo.getUri(), MARKER_PATH: marker, ...env },
				stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
			},
		);
		children.push(child);

		return child;
	};

	const executedSteps = () => (existsSync(marker) ? readFileSync(marker, 'utf8').trim().split('\n') : []);

	const waitFor = async (condition: () => boolean | Promise<boolean>) => {
		while (!(await condition())) {
			await sleep(200);
		}
	};

	it('should complete the run in a new process without repeating the completed step', async () => {
		const first = startProcess(['start'], { HANG_SECOND_STEP: '1' });
		const [runId] = await once(first, 'message');

		await waitFor(() => executedSteps().includes('second'));

		first.kill('SIGKILL');
		await once(first, 'exit');

		const snapshots = client.db('runtime').collection('mastra_workflow_snapshot');
		const readStatus = async () => {
			const run = await snapshots.findOne({ run_id: runId });
			const snapshot = typeof run?.snapshot === 'string' ? JSON.parse(run.snapshot) : run?.snapshot;

			return snapshot?.status;
		};

		await expect(readStatus()).resolves.toBe('running');

		startProcess([]);

		await waitFor(async () => (await readStatus()) === 'success');

		expect(executedSteps()).toEqual(['first', 'second', 'second']);
	});
});
