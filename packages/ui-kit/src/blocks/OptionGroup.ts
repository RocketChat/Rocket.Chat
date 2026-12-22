import * as z from 'zod';

import { OptionSchema } from './Option.js';
import { PlainTextSchema } from './text/PlainText.js';

export const OptionGroupSchema = z.object({
	label: PlainTextSchema,
	options: z.array(OptionSchema),
});

export type OptionGroup = z.infer<typeof OptionGroupSchema>;
