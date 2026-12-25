import * as z from 'zod';

import { PlainTextSchema } from './text/PlainText.js';
import { TextObjectSchema } from './TextObject.js';

export const OptionSchema = z.object({
	text: TextObjectSchema,
	value: z.string(),
	description: PlainTextSchema.optional(),
	url: z.string().optional(),
});

export type Option = z.infer<typeof OptionSchema>;
