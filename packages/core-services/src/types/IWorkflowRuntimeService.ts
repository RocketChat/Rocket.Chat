import type { IServiceClass } from './ServiceClass';

export type WorkflowRunStatus =
	| 'running'
	| 'success'
	| 'failed'
	| 'tripwire'
	| 'suspended'
	| 'waiting'
	| 'pending'
	| 'canceled'
	| 'bailed'
	| 'paused'
	| 'skipped';

export type WorkflowRun = {
	status: WorkflowRunStatus;
	suspendPayload?: unknown;
	result?: unknown;
	error?: { name?: string; message: string };
};

export interface IWorkflowRuntimeService extends IServiceClass {
	startRun(params: { workflowId: string; input: unknown }): Promise<{ runId: string }>;
	resumeRun(params: { workflowId: string; runId: string; payload: unknown }): Promise<{ runId: string }>;
	getRun(params: { workflowId: string; runId: string }): Promise<WorkflowRun>;
}
