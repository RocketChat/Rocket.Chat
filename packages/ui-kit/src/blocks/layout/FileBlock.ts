import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';

/** An uploaded file shown as a card with a link to download it. */
export const FileBlockSchema = z
	.object({
		type: z.literal('file'),
		file_id: z.string(),
		source: z.literal('local').optional(),
		...layoutBlockishShape,
	})
	.describe('An uploaded file shown as a card with a link to download it.');

export type FileBlock = z.infer<typeof FileBlockSchema>;
