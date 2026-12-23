import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import type { WorkflowRun } from '@rocket.chat/core-services';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

/** A database, a config file and the runtime processes that use them. */
export const createHarness = async () => {
	const dir = mkdtempSync(join(tmpdir(), 'workflow-runtime-agent-'));
	const configPath = join(dir, 'config.json');
	const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	const client = await MongoClient.connect(mongo.getUri());
	const kills: (() => Promise<void>)[] = [];

	const startRuntime = async (env: NodeJS.ProcessEnv = {}) => {
		const child = spawn(process.execPath, ['--import', require.resolve('tsx'), resolve(__dirname, 'agentProcess.ts')], {
			env: {
				PATH: process.env.PATH,
				NODE_ENV: 'production',
				MONGO_URL: mongo.getUri(),
				WORKFLOW_RUNTIME_CONFIG_PATH: configPath,
				...env,
			},
			stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
		});

		let output = '';
		const collect = (chunk: Buffer) => {
			output += chunk.toString();
		};
		child.stdout?.on('data', collect);
		child.stderr?.on('data', collect);

		const exited = once(child, 'exit');
		const kill = async () => {
			child.kill('SIGKILL');
			await exited;
		};
		kills.push(kill);

		await Promise.race([
			once(child, 'message'),
			exited.then(() => {
				throw new Error(`The runtime process exited:\n${output}`);
			}),
		]);

		let sequence = 0;
		const call = <T>(action: string, params: unknown): Promise<T> => {
			const id = ++sequence;

			return new Promise<T>((done, fail) => {
				const listener = (message: { id: number; result: T; error?: string }) => {
					if (message.id !== id) {
						return;
					}

					child.off('message', listener);
					if (message.error !== undefined) {
						fail(new Error(message.error));
						return;
					}
					done(message.result);
				};
				child.on('message', listener);
				child.send({ id, action, params });
			});
		};

		const waitForRun = async (workflowId: string, runId: string, status: WorkflowRun['status']): Promise<WorkflowRun> => {
			for (;;) {
				const run = await call<WorkflowRun>('getRun', { workflowId, runId });
				// Mastra stores the status `failed` shortly before it stores the error
				if (run.status === status && (status !== 'failed' || run.error)) {
					return run;
				}

				if (run.status === 'success' || (run.status === 'failed' && run.error)) {
					throw new Error(`Run ended as ${JSON.stringify(run)}:\n${output}`);
				}

				await sleep(100);
			}
		};

		const startRun = async (workflowId: string, input: unknown) => (await call<{ runId: string }>('startRun', { workflowId, input })).runId;

		return { call, startRun, waitForRun, kill, output: () => output };
	};

	return {
		startRuntime,
		writeConfig: (config: unknown) => writeFileSync(configPath, JSON.stringify(config)),
		/** Every document of the run store, as one text. */
		dumpStore: async () => {
			const db = client.db('runtime');
			const collections = await db.listCollections().toArray();

			return JSON.stringify(await Promise.all(collections.map(({ name }) => db.collection(name).find().toArray())));
		},
		stop: async () => {
			await Promise.all(kills.map((kill) => kill()));
			await client.close();
			await mongo.stop();
			rmSync(dir, { recursive: true, force: true });
		},
	};
};
