import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';

/** A short notice about something the reader should know, styled by its level. */
export const AlertBlockSchema = z.object({
	type: z.literal('alert'),
	/** At most 200 characters. */
	text: TextObjectSchema,
	/** Defaults to `default`. */
	level: z.enum(['default', 'info', 'warning', 'error', 'success']).optional(),
	...layoutBlockishShape,
});

export type AlertBlock = z.infer<typeof AlertBlockSchema>;
