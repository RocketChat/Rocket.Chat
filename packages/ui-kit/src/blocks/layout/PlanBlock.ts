import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TaskCardSchema } from './TaskCardBlock.js';

/** The steps of a multi-step task, such as an AI agent's, shown together under a title. */
export const PlanBlockSchema = z
	.object({
		type: z.literal('plan'),
		title: z.string(),
		tasks: z.array(TaskCardSchema).readonly(),
		...layoutBlockishShape,
	})
	.describe("The steps of a multi-step task, such as an AI agent's, shown together under a title.");

export type PlanBlock = z.infer<typeof PlanBlockSchema>;
