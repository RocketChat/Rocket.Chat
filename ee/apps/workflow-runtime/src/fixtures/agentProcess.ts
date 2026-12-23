/** A runtime process for the agent specs, which calls the service for its parent over IPC. */
import { createStep, createWorkflow } from '@mastra/core/workflows';
import { z } from 'zod';

import { loadConfig } from '../config';
import { createMastra, createStorage } from '../mastra';
import { WorkflowRuntimeService } from '../WorkflowRuntimeService';

const { MONGO_URL = '' } = process.env;

const schemas = { inputSchema: z.object({}), outputSchema: z.object({ text: z.string() }) };

/** Pauses, and calls agent `support` after the resume. */
const review = createWorkflow({ id: 'review', ...schemas })
	.then(
		createStep({
			id: 'ask',
			...schemas,
			resumeSchema: z.object({}),
			execute: async ({ resumeData, suspend, mastra }) => {
				if (!resumeData) {
					return suspend({});
				}

				const { text } = await mastra.getAgent('support').generate('Review');

				return { text };
			},
		}),
	)
	.commit();

void (async () => {
	const storage = createStorage({ url: MONGO_URL, dbName: 'runtime' });
	const service = new WorkflowRuntimeService(createMastra(loadConfig(process.env), storage, { review }));
	await service.started();

	process.on('message', async ({ id, action, params }: { id: number; action: 'startRun' | 'resumeRun' | 'getRun'; params: any }) => {
		try {
			process.send?.({ id, result: await service[action](params) });
		} catch (err) {
			process.send?.({ id, error: (err as Error).message });
		}
	});

	process.send?.('ready');
})();
