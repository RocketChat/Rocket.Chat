import { setTimeout as sleep } from 'node:timers/promises';

import { createStep, createWorkflow } from '@mastra/core/workflows';
import type { WorkflowRun } from '@rocket.chat/core-services';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { z } from 'zod';

import { createMastra, createStorage } from './mastra';
import { WorkflowRuntimeService } from './WorkflowRuntimeService';

const config = { providers: {}, mcpServers: {}, agents: {} };

const createApprovalWorkflow = () => {
	const approve = createStep({
		id: 'approve',
		inputSchema: z.object({ subject: z.string() }),
		outputSchema: z.object({ answer: z.string() }),
		suspendSchema: z.object({ question: z.string() }),
		resumeSchema: z.object({ approved: z.boolean() }),
		execute: async ({ inputData, resumeData, suspend }) => {
			if (!resumeData) {
				return suspend({ question: `Approve ${inputData.subject}?` });
			}

			return { answer: `${inputData.subject}: ${resumeData.approved}` };
		},
	});

	return createWorkflow({
		id: 'approval',
		inputSchema: z.object({ subject: z.string() }),
		outputSchema: z.object({ answer: z.string() }),
	})
		.then(approve)
		.commit();
};

const createFailingWorkflow = () => {
	const schemas = { inputSchema: z.object({}), outputSchema: z.object({}) };
	const fail = createStep({
		id: 'fail',
		...schemas,
		execute: async () => {
			throw new Error('The deploy failed');
		},
	});

	return createWorkflow({ id: 'failing', ...schemas })
		.then(fail)
		.commit();
};

const executed: string[] = [];

/** Pauses two workflows deep. */
const createNestedWorkflow = () => {
	const schemas = { inputSchema: z.object({ subject: z.string() }), outputSchema: z.object({ subject: z.string() }) };

	const prepare = createStep({
		id: 'prepare',
		...schemas,
		execute: async ({ inputData }) => {
			executed.push('prepare');

			return inputData;
		},
	});

	const confirm = createStep({
		id: 'confirm',
		...schemas,
		resumeSchema: z.object({ approved: z.boolean() }),
		execute: async ({ inputData, resumeData, suspend }) => {
			if (!resumeData) {
				return suspend({});
			}

			executed.push(`confirm: ${resumeData.approved}`);

			return inputData;
		},
	});

	const inner = createWorkflow({ id: 'inner', ...schemas })
		.then(prepare)
		.then(confirm)
		.commit();
	const middle = createWorkflow({ id: 'middle', ...schemas })
		.then(inner)
		.commit();

	return createWorkflow({ id: 'nested', ...schemas })
		.then(middle)
		.commit();
};

describe('WorkflowRuntimeService', () => {
	jest.setTimeout(120_000);

	let mongo: MongoMemoryReplSet;
	let service: WorkflowRuntimeService;
	let storage: ReturnType<typeof createStorage>;

	const startService = async () => {
		storage = createStorage({ url: mongo.getUri(), dbName: 'runtime' });
		service = new WorkflowRuntimeService(
			createMastra(config, storage, {
				approval: createApprovalWorkflow(),
				nested: createNestedWorkflow(),
				failing: createFailingWorkflow(),
			}),
		);
		await service.started();
	};

	const restartService = async () => {
		await service.stopped();
		await startService();
	};

	beforeAll(async () => {
		mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		await startService();
	});

	afterAll(async () => {
		await service?.stopped();
		await mongo?.stop();
	});

	const waitForStatus = async (runId: string, status: WorkflowRun['status'], workflowId = 'approval'): Promise<WorkflowRun> => {
		for (;;) {
			const run = await service.getRun({ workflowId, runId });
			if (run.status === status) {
				return run;
			}

			await sleep(50);
		}
	};

	const startPausedRun = async () => {
		const { runId } = await service.startRun({ workflowId: 'approval', input: { subject: 'deploy' } });
		await waitForStatus(runId, 'suspended');

		return runId;
	};

	it('should return a run ID and execute the run in the background', async () => {
		const { runId } = await service.startRun({ workflowId: 'approval', input: { subject: 'deploy' } });

		expect(runId).toEqual(expect.any(String));
		await expect(waitForStatus(runId, 'suspended')).resolves.toEqual({
			status: 'suspended',
			suspendPayload: { question: 'Approve deploy?' },
		});
	});

	it('should name the workflow that does not exist', async () => {
		await expect(service.startRun({ workflowId: 'missing', input: {} })).rejects.toThrow('Workflow "missing" does not exist');
	});

	it('should reject an input that does not match the schema', async () => {
		await expect(service.startRun({ workflowId: 'approval', input: { subject: 1 } })).rejects.toThrow(
			'Invalid input for workflow "approval": subject',
		);
	});

	it('should resume a paused run after a restart', async () => {
		const runId = await startPausedRun();
		await restartService();

		await expect(service.getRun({ workflowId: 'approval', runId })).resolves.toMatchObject({ status: 'suspended' });
		await expect(service.resumeRun({ workflowId: 'approval', runId, payload: { approved: true } })).resolves.toEqual({ runId });
		await expect(waitForStatus(runId, 'success')).resolves.toEqual({ status: 'success', result: { answer: 'deploy: true' } });
	});

	it('should keep the run paused when the resume payload is invalid', async () => {
		const runId = await startPausedRun();

		await expect(service.resumeRun({ workflowId: 'approval', runId, payload: { approved: 'yes' } })).rejects.toThrow(
			'Invalid payload for step "approve": approved',
		);
		await expect(service.getRun({ workflowId: 'approval', runId })).resolves.toMatchObject({ status: 'suspended' });
	});

	it('should reject the resume of a finished run and read it after a restart', async () => {
		const runId = await startPausedRun();
		await service.resumeRun({ workflowId: 'approval', runId, payload: { approved: false } });
		await waitForStatus(runId, 'success');

		await expect(service.resumeRun({ workflowId: 'approval', runId, payload: { approved: true } })).rejects.toThrow(
			'is not paused: its status is "success"',
		);

		await restartService();

		await expect(service.getRun({ workflowId: 'approval', runId })).resolves.toEqual({
			status: 'success',
			result: { answer: 'deploy: false' },
		});
	});

	it('should check the resume payload against the step that is paused inside a nested workflow', async () => {
		executed.length = 0;
		const { runId } = await service.startRun({ workflowId: 'nested', input: { subject: 'deploy' } });
		await waitForStatus(runId, 'suspended', 'nested');

		await expect(service.resumeRun({ workflowId: 'nested', runId, payload: { approved: 'yes' } })).rejects.toThrow(
			'Invalid payload for step "middle.inner.confirm": approved',
		);
		await expect(service.getRun({ workflowId: 'nested', runId })).resolves.toMatchObject({ status: 'suspended' });

		await service.resumeRun({ workflowId: 'nested', runId, payload: { approved: true } });

		await expect(waitForStatus(runId, 'success', 'nested')).resolves.toEqual({ status: 'success', result: { subject: 'deploy' } });
		expect(executed).toEqual(['prepare', 'confirm: true']);
	});

	it('should never answer `failed` without the error of the run', async () => {
		for (let attempt = 0; attempt < 10; attempt++) {
			const { runId } = await service.startRun({ workflowId: 'failing', input: {} });

			let run: WorkflowRun;
			do {
				run = await service.getRun({ workflowId: 'failing', runId });
			} while (run.status !== 'failed');

			expect(run).toEqual({ status: 'failed', error: { name: 'Error', message: 'The deploy failed' } });
		}
	});

	it('should answer `failed` in a limited time when the store holds no error', async () => {
		const runId = await startPausedRun();
		const workflows = await storage.getStore('workflows');
		await workflows?.updateWorkflowState({ workflowName: 'approval', runId, opts: { status: 'failed' } });
		const start = Date.now();

		await expect(service.getRun({ workflowId: 'approval', runId })).resolves.toEqual({
			status: 'failed',
			error: { name: 'Error', message: `The store holds no error for run "${runId}"` },
		});
		expect(Date.now() - start).toBeLessThan(5_000);
	});

	it('should say that an unknown run does not exist', async () => {
		await expect(service.getRun({ workflowId: 'approval', runId: 'missing' })).rejects.toThrow(
			'Run "missing" of workflow "approval" does not exist',
		);
	});
});
