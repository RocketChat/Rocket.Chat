import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const ImageBlockSchema = z.object({
	type: z.literal('image'),
	imageUrl: z.string(),
	altText: z.string(),
	title: PlainTextSchema.optional(),
	...layoutBlockishShape,
});

export type ImageBlock = z.infer<typeof ImageBlockSchema>;
