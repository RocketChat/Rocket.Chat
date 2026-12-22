import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';

/** A longer piece of formatted text, written in Markdown, rendered like a chat message. */
export const MarkdownBlockSchema = z
	.object({
		type: z.literal('markdown'),
		text: z.string(),
		...layoutBlockishShape,
	})
	.describe('A longer piece of formatted text, written in Markdown, rendered like a chat message.');

export type MarkdownBlock = z.infer<typeof MarkdownBlockSchema>;
