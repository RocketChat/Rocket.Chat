/** A runtime process for the recovery spec: with `start` as argument it starts a run, without it it only recovers. */
import { appendFileSync } from 'node:fs';

import { createStep, createWorkflow } from '@mastra/core/workflows';
import { z } from 'zod';

import { createMastra, createStorage } from '../mastra';
import { WorkflowRuntimeService } from '../WorkflowRuntimeService';

const { MONGO_URL = '', MARKER_PATH = '', HANG_SECOND_STEP } = process.env;

const step = (id: string, hang: boolean) =>
	createStep({
		id,
		inputSchema: z.object({}),
		outputSchema: z.object({}),
		execute: async () => {
			appendFileSync(MARKER_PATH, `${id}\n`);

			if (hang) {
				await new Promise(() => undefined);
			}

			return {};
		},
	});

const workflow = createWorkflow({ id: 'fixture', inputSchema: z.object({}), outputSchema: z.object({}) })
	.then(step('first', false))
	.then(step('second', Boolean(HANG_SECOND_STEP)))
	.commit();

void (async () => {
	const storage = createStorage({ url: MONGO_URL, dbName: 'runtime' });
	const mastra = createMastra({ providers: {}, mcpServers: {}, agents: {} }, storage, { fixture: workflow });

	await new WorkflowRuntimeService(mastra).started();

	if (process.argv[2] === 'start') {
		const run = await mastra.getWorkflow('fixture').createRun();
		await run.startAsync({ inputData: {} });

		process.send?.(run.runId);
	}
})();
