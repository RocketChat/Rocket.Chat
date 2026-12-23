import { setTimeout as sleep } from 'node:timers/promises';

import type { Mastra } from '@mastra/core/mastra';
import type { AnyWorkflow } from '@mastra/core/workflows';
import { ServiceClass } from '@rocket.chat/core-services';
import type { IWorkflowRuntimeService, WorkflowRun } from '@rocket.chat/core-services';

type Schema = NonNullable<AnyWorkflow['inputSchema']>;

const findWorkflow = (mastra: Mastra, workflowId: string): AnyWorkflow => {
	const workflow = Object.values(mastra.listWorkflows()).find(({ id }) => id === workflowId);
	if (!workflow) {
		throw new Error(`Workflow "${workflowId}" does not exist`);
	}

	return workflow;
};

const findRun = async (workflow: AnyWorkflow, runId: string) => {
	const run = await workflow.getWorkflowRunById(runId, { withNestedWorkflows: false });
	if (!run) {
		throw new Error(`Run "${runId}" of workflow "${workflow.id}" does not exist`);
	}

	return run;
};

const ERROR_WAIT_MS = 2_000;
const ERROR_POLL_MS = 50;

/** Reads a run, and gives a failed one a limited time to get its error, which can be stored after its status. */
const findSettledRun = async (workflow: AnyWorkflow, runId: string) => {
	const deadline = Date.now() + ERROR_WAIT_MS;
	let run = await findRun(workflow, runId);
	while (run.status === 'failed' && !run.error && Date.now() < deadline) {
		await sleep(ERROR_POLL_MS);
		run = await findRun(workflow, runId);
	}

	return run;
};

type StepNode = { resumeSchema?: Schema; steps?: Record<string, StepNode> };

/** The step that waits for the resume payload, which can be inside nested workflows. */
const findPausedStep = (workflow: AnyWorkflow, path: string[]): StepNode | undefined =>
	path.reduce<StepNode | undefined>((parent, stepId) => parent?.steps?.[stepId], workflow as StepNode);

const assertValid = async (schema: Schema | undefined, value: unknown, subject: string): Promise<void> => {
	const result = await schema?.['~standard'].validate(value);
	if (result?.issues) {
		const issues = result.issues.map(({ path = [], message }) => {
			const keys = path.map((segment) => String(typeof segment === 'object' ? segment.key : segment));

			return `${keys.join('.') || '(root)'}: ${message}`;
		});

		throw new Error(`Invalid ${subject}: ${issues.join('; ')}`);
	}
};

export class WorkflowRuntimeService extends ServiceClass implements IWorkflowRuntimeService {
	protected name = 'workflow-runtime';

	constructor(private readonly mastra: Mastra) {
		super();
	}

	override async started(): Promise<void> {
		await this.mastra.startWorkers();
	}

	override async stopped(): Promise<void> {
		await this.mastra.shutdown();
	}

	/** Starts a run in the background. An invalid request is rejected before a run is stored. */
	async startRun({ workflowId, input }: { workflowId: string; input: unknown }): Promise<{ runId: string }> {
		const workflow = findWorkflow(this.mastra, workflowId);
		await assertValid(workflow.inputSchema, input, `input for workflow "${workflowId}"`);

		const run = await workflow.createRun();

		return run.startAsync({ inputData: input });
	}

	/** Resumes a paused run in the background. Mastra only logs a bad resume, so it is rejected here. */
	async resumeRun({ workflowId, runId, payload }: { workflowId: string; runId: string; payload: unknown }): Promise<{ runId: string }> {
		const workflow = findWorkflow(this.mastra, workflowId);
		const { status, steps = {}, suspendedPaths = {} } = await findRun(workflow, runId);
		if (status !== 'suspended') {
			throw new Error(`Run "${runId}" is not paused: its status is "${status}"`);
		}

		const [stepId, ...others] = Object.keys(suspendedPaths);
		if (others.length) {
			throw new Error(`Run "${runId}" is paused on more than one step, which cannot be resumed`);
		}

		// `suspendedPaths` names only the top step. The pause payload of that step holds the rest of the path.
		const step = steps[stepId];
		const nestedPath: string[] = (step && 'suspendPayload' in step && step.suspendPayload?.__workflow_meta?.path) || [];
		const path = [stepId, ...nestedPath];

		await assertValid(findPausedStep(workflow, path)?.resumeSchema, payload, `payload for step "${path.join('.')}"`);

		const run = await workflow.createRun({ runId });

		return run.resumeAsync({ resumeData: payload });
	}

	async getRun({ workflowId, runId }: { workflowId: string; runId: string }): Promise<WorkflowRun> {
		const { status, steps = {}, suspendedPaths = {}, result, error } = await findSettledRun(findWorkflow(this.mastra, workflowId), runId);

		if (status === 'suspended') {
			const [stepId] = Object.keys(suspendedPaths);
			const step = steps[stepId];
			const { __workflow_meta: _, ...suspendPayload } = (step && 'suspendPayload' in step && step.suspendPayload) || {};

			return { status, suspendPayload };
		}

		const failure = error || (status === 'failed' && { name: 'Error', message: `The store holds no error for run "${runId}"` });

		return {
			status,
			...(status === 'success' && { result }),
			// A stored error keeps its other properties, which can hold the full request of a provider
			...(failure && { error: { name: failure.name, message: failure.message } }),
		};
	}
}
