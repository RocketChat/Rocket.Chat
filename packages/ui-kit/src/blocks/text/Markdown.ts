import * as z from 'zod';

import { withTranslationsShape } from '../WithTranslations.js';

export const MarkdownSchema = z.object({
	type: z.literal('mrkdwn'),
	text: z.string(),
	verbatim: z.boolean().optional(),
	...withTranslationsShape,
});

export type Markdown = z.infer<typeof MarkdownSchema>;
