import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';

export const DividerBlockSchema = z.object({
	type: z.literal('divider'),
	...layoutBlockishShape,
});

export type DividerBlock = z.infer<typeof DividerBlockSchema>;
