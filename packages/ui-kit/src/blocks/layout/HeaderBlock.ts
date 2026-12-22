import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { PlainTextSchema } from '../text/PlainText.js';

/** A large title that separates sections of a surface. */
export const HeaderBlockSchema = z
	.object({
		type: z.literal('header'),
		text: PlainTextSchema,
		...layoutBlockishShape,
	})
	.describe('A large title that separates sections of a surface.');

export type HeaderBlock = z.infer<typeof HeaderBlockSchema>;
