import { createStep, createWorkflow } from '@mastra/core/workflows';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { z } from 'zod';

import { createMastra, createStorage } from './mastra';

const mockLog = jest.fn();

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = mockLog;

		info = mockLog;

		warn = mockLog;

		error = mockLog;
	},
}));

const config = { providers: {}, mcpServers: {}, agents: {} };

const succeed = createStep({
	id: 'succeed',
	inputSchema: z.object({}),
	outputSchema: z.object({ done: z.boolean() }),
	execute: async () => ({ done: true }),
});

const createRequestError = () =>
	Object.assign(new Error('request rejected'), {
		requestBodyValues: { authorization: 'sk-secret' },
		cause: new Error('sk-secret'),
	});

const fail = createStep({
	id: 'fail',
	inputSchema: z.object({}),
	outputSchema: z.object({}),
	execute: async () => {
		throw createRequestError();
	},
});

const schemas = { inputSchema: z.object({}), outputSchema: z.any() };

const succeeding = createWorkflow({ id: 'succeed', ...schemas })
	.then(succeed)
	.commit();

const failing = createWorkflow({ id: 'fail', ...schemas })
	.then(fail)
	.commit();

describe('createMastra', () => {
	jest.setTimeout(120_000);

	let mongo: MongoMemoryReplSet;
	let client: MongoClient;
	let storage: ReturnType<typeof createStorage>;
	let mastra: ReturnType<typeof createMastra>;

	beforeAll(async () => {
		mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		client = await MongoClient.connect(mongo.getUri());
		storage = createStorage({ url: mongo.getUri(), dbName: 'runtime' });
		mastra = createMastra(config, storage, { succeed: succeeding, fail: failing });
		await mastra.startWorkers();
	});

	afterAll(async () => {
		await mastra?.shutdown();
		await client?.close();
		await mongo?.stop();
	});

	beforeEach(() => {
		mockLog.mockClear();
	});

	it('should use a store that reports run fencing', async () => {
		const workflows = await storage.getStore('workflows');

		await expect(workflows?.supportsRunFencing()).resolves.toBe(true);
	});

	it('should create only mastra_ collections when a run completes', async () => {
		const run = await mastra.getWorkflow('succeed').createRun();

		await expect(run.start({ inputData: {} })).resolves.toMatchObject({ status: 'success' });

		const names = (await client.db('runtime').listCollections().toArray()).map(({ name }) => name);

		expect(names).toContain('mastra_workflow_snapshot');
		expect(names.filter((name) => !name.startsWith('mastra_'))).toEqual([]);
	});

	it('should log only the name, message and stack of an error with request data', () => {
		const error = createRequestError();
		const { name, message, stack } = error;

		mastra.getLogger().error('Request failed', error, { nested: [{ error }], serialized: { ...error, name, message } });

		expect(mockLog.mock.calls).toEqual([
			[
				{
					msg: 'Request failed',
					args: [
						{ name, message, stack },
						{ nested: [{ error: { name, message, stack } }], serialized: { name, message } },
					],
				},
			],
		]);
	});

	it('should not log the request data of a failed step', async () => {
		const run = await mastra.getWorkflow('fail').createRun();

		await expect(run.start({ inputData: {} })).resolves.toMatchObject({ status: 'failed' });

		expect(mockLog).toHaveBeenCalled();
		expect(JSON.stringify(mockLog.mock.calls)).toContain('request rejected');
		expect(JSON.stringify(mockLog.mock.calls)).not.toContain('sk-secret');
	});
});
