import * as z from 'zod';

import { withTranslationsShape } from '../WithTranslations.js';

export const PlainTextSchema = z.object({
	type: z.literal('plain_text'),
	text: z.string(),
	emoji: z.boolean().optional(),
	...withTranslationsShape,
});

export type PlainText = z.infer<typeof PlainTextSchema>;
