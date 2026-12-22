import * as z from 'zod';

import { ImageElementSchema } from '../elements/ImageElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';

export const ContextBlockElementsSchema = z.discriminatedUnion('type', [TextObjectSchema, ImageElementSchema]);

export type ContextBlockElements = z.infer<typeof ContextBlockElementsSchema>;

export const ContextBlockSchema = z.object({
	type: z.literal('context'),
	elements: z.array(ContextBlockElementsSchema).readonly(),
	...layoutBlockishShape,
});

export type ContextBlock = z.infer<typeof ContextBlockSchema>;
