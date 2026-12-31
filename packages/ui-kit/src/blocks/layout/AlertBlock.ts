import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';

/** A short notice about something the reader should know, styled by its level. */
export const AlertBlockSchema = z
	.object({
		type: z.literal('alert'),
		/** At most 200 characters. */
		text: TextObjectSchema.describe('At most 200 characters.'),
		/** Defaults to `default`. */
		level: z.enum(['default', 'info', 'warning', 'error', 'success']).optional().describe('Defaults to `default`.'),
		...layoutBlockishShape,
	})
	.describe('A short notice about something the reader should know, styled by its level.');

export type AlertBlock = z.infer<typeof AlertBlockSchema>;
