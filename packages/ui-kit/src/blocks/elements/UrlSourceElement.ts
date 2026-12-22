import * as z from 'zod';

/** A link to a page a task drew on, such as a document an AI agent read; typed only for the `sources` of a `task_card`. */
export const UrlSourceElementSchema = z
	.object({
		type: z.literal('url'),
		url: z.string(),
		text: z.string(),
	})
	.describe('A link to a page a task drew on, such as a document an AI agent read; typed only for the `sources` of a `task_card`.');

export type UrlSourceElement = z.infer<typeof UrlSourceElementSchema>;
