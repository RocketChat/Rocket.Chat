import * as z from 'zod';

import { UrlSourceElementSchema } from '../elements/UrlSourceElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { RichTextBlockSchema } from './RichTextBlock.js';

export const TaskStatusSchema = z.enum(['pending', 'in_progress', 'complete', 'error']);

export type TaskStatus = z.infer<typeof TaskStatusSchema>;

/** What a task shows, whether it stands alone as a `task_card` or sits in a `plan`. */
export const TaskCardSchema = z
	.object({
		/** Tells the tasks of a plan apart, so an app can update one of them. */
		task_id: z.string().describe('Tells the tasks of a plan apart, so an app can update one of them.'),
		title: z.string(),
		status: TaskStatusSchema,
		/** What the task sets out to do. */
		details: RichTextBlockSchema.optional().describe('What the task sets out to do.'),
		/** What the task produced. */
		output: RichTextBlockSchema.optional().describe('What the task produced.'),
		sources: z.array(UrlSourceElementSchema).readonly().optional(),
		/** Shows `details` as the first line instead of the title. */
		hide_title: z.boolean().optional().describe('Shows `details` as the first line instead of the title.'),
	})
	.describe('What a task shows, whether it stands alone as a `task_card` or sits in a `plan`.');

export type TaskCard = z.infer<typeof TaskCardSchema>;

/** One step of a multi-step task, such as an AI agent's, with its status. */
export const TaskCardBlockSchema = z
	.object({
		type: z.literal('task_card'),
		...TaskCardSchema.shape,
		...layoutBlockishShape,
	})
	.describe("One step of a multi-step task, such as an AI agent's, with its status.");

export type TaskCardBlock = z.infer<typeof TaskCardBlockSchema>;
